from keyboard import press, release
import datetime
import time

def execute_shortcut():
    # 发送 Ctrl + Shift + H 组合键
    press('ctrl')
    press('shift')
    press('h')

    # 保持按键按住一段时间（可选）
    time.sleep(0.1)

    # 释放 h 键
    release('h')

    # 释放 shift 键
    release('shift')

    # 释放 ctrl 键
    release('ctrl')

def get_execution_time():
    print("请输入要设置的时间点（年、月、日、时、分、秒）：")
    year = int(input("年: "))
    month = int(input("月: "))
    day = int(input("日: "))
    hour = int(input("时: "))
    minute = int(input("分: "))
    second = int(input("秒: "))

    return datetime.datetime(year, month, day, hour, minute, second)

def main():
    # 获取执行时间
    execution_time = get_execution_time()

    # 计算等待时间
    current_time = datetime.datetime.now()
    delta = (execution_time - current_time).total_seconds()

    if delta < 0:
        print("指定的时间已经过去，请选择未来的时间点。")
        return

    # 提示等待信息
    print(f"脚本将在 {execution_time} 执行组合键操作。")
    print(f"等待 {delta:.2f} 秒...")
    time.sleep(delta)

    # 提醒用户倒计时开始
    print("正在等待执行时间...")
    seconds_remaining = 5
    for i in range(seconds_remaining, 0, -1):
        print(f"将在{i}秒后执行操作...", end='\r')
        time.sleep(1)
    print("\n准备就绪！")

    # 执行组合键
    execute_shortcut()

    print("任务完成！")

if __name__ == "__main__":
    main()