import EventKit
import Foundation

struct Op: Codable {
    let op: String
    let uid: String
    let title: String?
    let start: String?
    let end: String?
    let notes: String?
    /// 相对开始时间的提醒（分钟，负数=提前）。缺省 15 分钟前。
    let alarmMinutes: [Int]?
}

struct Request: Codable {
    let calendar: String
    let ops: [Op]
    /// 若 true：先清空该日历在 wipeFrom…wipeTo 内全部事件，再跑 ops
    let wipe: Bool?
    let wipeFrom: String?
    let wipeTo: String?
}

struct OpResult: Codable {
    let uid: String
    let op: String
    let ok: Bool
    let eventId: String?
    let error: String?
}

struct Response: Codable {
    let ok: Bool
    let calendar: String
    let results: [OpResult]
    let error: String?
}

let iso = ISO8601DateFormatter()
iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
let iso2 = ISO8601DateFormatter()
iso2.formatOptions = [.withInternetDateTime]

func parseDate(_ s: String) -> Date? {
    if let d = iso.date(from: s) { return d }
    return iso2.date(from: s)
}

func emit(_ resp: Response, code: Int32 = 0) -> Never {
    let data = try! JSONEncoder().encode(resp)
    FileHandle.standardOutput.write(data)
    FileHandle.standardOutput.write(Data([0x0a]))
    exit(code)
}

func fail(_ msg: String) -> Never {
    emit(Response(ok: false, calendar: "", results: [], error: msg), code: 1)
}

func loadRequest() -> Request {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard !data.isEmpty else { fail("empty stdin") }
    do { return try JSONDecoder().decode(Request.self, from: data) }
    catch { fail("bad json: \(error)") }
}

func hasAccess() -> Bool {
    let status = EKEventStore.authorizationStatus(for: .event)
    if #available(macOS 14.0, *) {
        return status == .fullAccess
    }
    return status.rawValue == 3 // authorized
}

func requestAccess(store: EKEventStore) -> Bool {
    if hasAccess() { return true }
    let sem = DispatchSemaphore(value: 0)
    var granted = false
    if #available(macOS 14.0, *) {
        store.requestFullAccessToEvents { ok, _ in
            granted = ok
            sem.signal()
        }
    } else {
        store.requestAccess(to: .event) { ok, _ in
            granted = ok
            sem.signal()
        }
    }
    _ = sem.wait(timeout: .now() + 12)
    return granted || hasAccess()
}

func ensureCalendar(store: EKEventStore, name: String) -> EKCalendar {
    if let existing = store.calendars(for: .event).first(where: { $0.title == name }) {
        return existing
    }
    let cal = EKCalendar(for: .event, eventStore: store)
    cal.title = name
    let sources = store.sources
    // 优先 iCloud/CalDAV，否则 iPhone 小组件看不到
    let calDAV = sources.first(where: { $0.sourceType == .calDAV })
    let local = sources.first(where: { $0.sourceType == .local })
    cal.source = calDAV ?? local ?? store.defaultCalendarForNewEvents?.source ?? sources[0]
    do { try store.saveCalendar(cal, commit: true) }
    catch { fail("create calendar: \(error)") }
    return cal
}

func findEvent(store: EKEventStore, calendar: EKCalendar, uid: String, around start: Date?) -> EKEvent? {
    let center = start ?? Date()
    let startDate = center.addingTimeInterval(-60 * 60 * 24 * 14)
    let endDate = center.addingTimeInterval(60 * 60 * 24 * 21)
    let pred = store.predicateForEvents(withStart: startDate, end: endDate, calendars: [calendar])
    let marker = "rixin-uid:\(uid)"
    return store.events(matching: pred).first(where: { ($0.notes ?? "").contains(marker) })
}

func wipeCalendar(store: EKEventStore, calendar: EKCalendar, from: Date, to: Date) -> Int {
    let pred = store.predicateForEvents(withStart: from, end: to, calendars: [calendar])
    let evs = store.events(matching: pred)
    var n = 0
    for ev in evs {
        do {
            try store.remove(ev, span: .thisEvent, commit: false)
            n += 1
        } catch {
            // continue
        }
    }
    return n
}

func apply() {
    let req = loadRequest()
    let store = EKEventStore()
    guard requestAccess(store: store) else {
        fail("calendar access denied — 系统设置→隐私与安全性→日历，允许终端/Python/rixin-cal")
    }
    let cal = ensureCalendar(store: store, name: req.calendar.isEmpty ? "日新" : req.calendar)
    var out: [OpResult] = []
    if req.wipe == true {
        let from = parseDate(req.wipeFrom ?? "") ?? Date().addingTimeInterval(-60 * 60 * 24 * 60)
        let to = parseDate(req.wipeTo ?? "") ?? Date().addingTimeInterval(60 * 60 * 24 * 90)
        let n = wipeCalendar(store: store, calendar: cal, from: from, to: to)
        out.append(OpResult(uid: "wipe", op: "wipe", ok: true, eventId: nil, error: "removed \(n)"))
    }
    for op in req.ops {
        if op.op == "upsert" {
            guard let title = op.title, let startS = op.start, let endS = op.end,
                  let start = parseDate(startS), let end = parseDate(endS) else {
                out.append(OpResult(uid: op.uid, op: op.op, ok: false, eventId: nil, error: "missing title/start/end"))
                continue
            }
            let marker = "rixin-uid:\(op.uid)"
            let ev = findEvent(store: store, calendar: cal, uid: op.uid, around: start) ?? EKEvent(eventStore: store)
            ev.calendar = cal
            ev.title = title
            ev.startDate = start
            ev.endDate = end
            let body = op.notes ?? ""
            ev.notes = body.contains(marker) ? body : (body.isEmpty ? marker : body + "\n\n" + marker)
            // 提醒：默认提前 15 分钟；可传多个相对偏移（分钟，负=提前）
            let mins = (op.alarmMinutes?.isEmpty == false) ? op.alarmMinutes! : [-15]
            ev.alarms = mins.map { EKAlarm(relativeOffset: TimeInterval($0 * 60)) }
            do {
                try store.save(ev, span: .thisEvent, commit: false)
                out.append(OpResult(uid: op.uid, op: "upsert", ok: true, eventId: ev.eventIdentifier, error: nil))
            } catch {
                out.append(OpResult(uid: op.uid, op: "upsert", ok: false, eventId: nil, error: "\(error)"))
            }
        } else if op.op == "delete" {
            if let ev = findEvent(store: store, calendar: cal, uid: op.uid, around: nil) {
                do {
                    try store.remove(ev, span: .thisEvent, commit: false)
                    out.append(OpResult(uid: op.uid, op: "delete", ok: true, eventId: ev.eventIdentifier, error: nil))
                } catch {
                    out.append(OpResult(uid: op.uid, op: "delete", ok: false, eventId: nil, error: "\(error)"))
                }
            } else {
                out.append(OpResult(uid: op.uid, op: "delete", ok: true, eventId: nil, error: "already gone"))
            }
        } else {
            out.append(OpResult(uid: op.uid, op: op.op, ok: false, eventId: nil, error: "unknown op"))
        }
    }
    do { try store.commit() }
    catch { fail("commit: \(error)") }
    emit(Response(ok: true, calendar: cal.title, results: out, error: nil))
}

apply()
