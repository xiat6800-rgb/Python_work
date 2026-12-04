import pyautogui
import time
from datetime import datetime, timedelta
import sys

def get_valid_time():
    """获取有效的 YYYY-MM-DD HH:MM:SS 时间格式"""
    while True:
        try:
            # 用户输入示例：2023-10-05 09:30:00
            time_input = input("请输入时间（格式：YYYY-MM-DD HH:MM:SS）：")
            new_time = datetime.strptime(time_input, "%Y-%m-%d %H:%M:%S")
            return new_time
        except ValueError:
            print("时间格式无效，请重新输入。")

def get_valid_coordinates():
    """获取有效的坐标（x,y）"""
    while True:
        try:
            # 用户输入示例：1024,768
            coordinates_input = input("请输入坐标（格式：x,y）：")
            x, y = map(int, coordinates_input.split(","))
            
            # 验证坐标是否在屏幕上有效
            screen_width, screen_height = pyautogui.size()
            if x < 0 or y < 0 or x >= screen_width or y >= screen_height:
                raise ValueError("坐标超出屏幕范围。")
                
            return (x, y)
        except ValueError as e:
            print(e)

def main():
    target_clicks = []  # 存储时间点和对应的坐标 [(datetime_obj, (x,y))]
    
    while True:
        print("\n功能菜单:")
        print("1. 添加指定时间")
        print("2. 删除指定时间")
        print("3. 查看所有时间")
        print("4. 开始运行程序")
        print("5. 退出程序")
        
        choice = input("\请输入选项（1-5）：").strip()
        
        if choice == '1':
            # 添加指定时间和坐标
            new_time = get_valid_time()
            click_coordinate = get_valid_coordinates()
            target_clicks.append((new_time, click_coordinate))
            print(f"已添加时间点：{new_time.strftime('%Y-%m-%d %H:%M:%S')}，坐标：{click_coordinate}")
            
        elif choice == '2':
            # 删除指定时间
            if not target_clicks:
                print("当前没有设置任何时间。")
                continue
                
            view_target_times(target_clicks)
            index = int(input("\请输入要删除的时间点索引："))
            if 0 <= index < len(target_clicks):
                del target_clicks[index]
                print("删除成功。")
            else:
                print("无效的索引值。")
                
        elif choice == '3':
            # 查看所有时间
            view_target_times(target_clicks)
            
        elif choice == '4':
            # 开始运行程序
            try:
                while True:
                    current_time = datetime.now()
                    
                    for i, (time_obj, coordinate) in enumerate(target_clicks):
                        if current_time >= time_obj:
                            x, y = coordinate
                            
                            # 在指定坐标点击
                            pyautogui.moveTo(x, y)
                            pyautogui.click()
                            
                            print(f"已点击：{current_time.strftime('%Y-%m-%d %H:%M:%S')} 在坐标 {x},{y}")
                            
                            # 更新时间为明天的同一时间点
                            tomorrow = current_time + timedelta(days=1)
                            new_target_time = time_obj.replace(
                                year=tomorrow.year,
                                month=tomorrow.month,
                                day=tomorrow.day,
                                hour=time_obj.hour,
                                minute=time_obj.minute,
                                second=time_obj.second
                            )
                            target_clicks[i] = (new_target_time, coordinate)
                            
                    time.sleep(1)
                    
            except KeyboardInterrupt:
                print("\n程序已停止。")
                
        elif choice == '5':
            print("退出程序。")
            break
            
def view_target_times(target_clicks):
    if not target_clicks:
        print("当前没有设置任何时间。")
        return
        
    for i, (time_obj, coordinate) in enumerate(target_clicks):
        print(f"{i}. {time_obj.strftime('%Y-%m-%d %H:%M:%S')} - 坐标：{coordinate[0]},{coordinate[1]}")

if __name__ == "__main__":
    main()