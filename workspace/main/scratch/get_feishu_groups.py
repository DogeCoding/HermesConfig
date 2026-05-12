import json
import os
import lark_oapi as lark
from lark_oapi.api.im.v1 import *

def main():
    # 从环境变量获取app id和secret
    app_id = os.getenv("FEISHU_APP_ID")
    app_secret = os.getenv("FEISHU_APP_SECRET")
    
    if not app_id or not app_secret:
        print("请先配置FEISHU_APP_ID和FEISHU_APP_SECRET环境变量")
        return

    # 创建client
    client = lark.Client.builder() \
        .app_id(app_id) \
        .app_secret(app_secret) \
        .log_level(lark.LogLevel.INFO) \
        .build()

    # 构造请求对象
    request: SearchChatRequest = SearchChatRequest.builder() \
        .user_id_type("open_id") \
        .query("项目") \
        .page_size(50) \
        .build()

    # 发起请求
    response: SearchChatResponse = client.im.v1.chat.search(request)

    # 处理失败返回
    if not response.success():
        print(f"获取群列表失败: code={response.code}, msg={response.msg}, log_id={response.get_log_id()}")
        return

    # 处理业务结果
    print("找到的项目相关群聊：")
    for chat in response.data.items:
        print(f"群名称：{chat.name}，群ID：{chat.chat_id}")

if __name__ == "__main__":
    main()
