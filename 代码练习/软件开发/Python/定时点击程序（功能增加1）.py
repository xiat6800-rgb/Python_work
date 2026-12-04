import pyautogui
import time
from datetime import datetime, timedelta
import sys
import json
import os

# 配置文件路径
CONFIG_FILE = "scheduled_clicks.json"

def get_valid_time():
    """获取有效的 YYYY-MM-DD HH:MM:SS 时间格式"""
    while True:
        try:
            print("示例：2025-04-05 10:30:00")
            time_input = input("请输入时间（格式：YYYY-MM-DD HH:MM:SS）：").strip()
            new_time = datetime.strptime(time_input, "%Y-%m-%d %H:%M:%S")
            return new_time
        except ValueError:
            print("时间格式无效，请重新输入。")

def get_valid_coordinates():
    """获取有效的坐标（x,y）"""
    while True:
        try:
            print("示例：1024,768")
            coordinates_input = input("请输入坐标（格式：x,y）：").strip()
            x, y = map(int, coordinates_input.split(","))
            
            # 验证坐标是否在屏幕上有效
            screen_width, screen_height = pyautogui.size()
            if x < 0 or y < 0 or x >= screen_width or y >= screen_height:
                raise ValueError(f"坐标超出屏幕范围。屏幕尺寸：{screen_width}x{screen_height}")
                
            return (x, y)
        except ValueError as e:
            print(e)
        except Exception as e:
            print("坐标格式错误，请重新输入。")

def load_scheduled_clicks():
    """从文件加载定时点击任务"""
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
                scheduled_clicks = []
                for item in data:
                    scheduled_clicks.append(((
                        datetime.strptime(item['time'], "%Y-%m-%d %H:%M:%S"),
                        (item['x'], item['y'])
                    )))
                return scheduled_clicks
        except Exception as e:
            print(f"加载配置文件失败：{e}")
            return []
    return []

def save_scheduled_clicks(scheduled_clicks):
    """保存定时点击任务到文件"""
    try:
        data = []
        for time_obj, coordinate in scheduled_clicks:
            data.append({
                'time': time_obj.strftime("%Y-%m-%d %H:%M:%S"),
                'x': coordinate[0],
                'y': coordinate[1]
            })
        with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        print("任务已保存到配置文件。")
    except Exception as e:
        print(f"保存配置文件失败：{e}")

def view_target_times(target_clicks):
    """查看所有时间点"""
    if not target_clicks:
        print("当前没有设置任何时间。")
        return
        
    print("\n已设置的时间点：")
    for i, (time_obj, coordinate) in enumerate(target_clicks):
        print(f"{i}. {time_obj.strftime('%Y-%m-%d %H:%M:%S')} - 坐标：{coordinate[0]},{coordinate[1]}")

def add_time_point(target_clicks):
    """添加指定时间和坐标"""
    new_time = get_valid_time()
    click_coordinate = get_valid_coordinates()
    target_clicks.append((new_time, click_coordinate))
    print(f"已添加时间点：{new_time.strftime('%Y-%m-%d %H:%M:%S')}，坐标：{click_coordinate}")

def delete_time_point(target_clicks):
    """删除指定时间点"""
    if not target_clicks:
        print("当前没有设置任何时间。")
        return
        
    view_target_times(target_clicks)
    try:
        index = int(input("\n请输入要删除的时间点索引："))
        if 0 <= index < len(target_clicks):
            del target_clicks[index]
            print("删除成功。")
        else:
            print("无效的索引值。")
    except ValueError:
        print("请输入有效的数字。")

def edit_time_point(target_clicks):
    """编辑指定时间和坐标"""
    if not target_clicks:
        print("当前没有设置任何时间。")
        return
        
    view_target_times(target_clicks)
    try:
        index = int(input("\n请输入要编辑的时间点索引："))
        if 0 <= index < len(target_clicks):
            old_time, coordinate = target_clicks[index]
            
            # 提示用户选择是要修改时间还是坐标，或者两者都改
            edit_menu = [
                "1. 修改时间",
                "2. 修改坐标",
                "3. 同时修改时间和坐标"
            ]
            
            print("\n编辑选项：")
            for option in edit_menu:
                print(option)
                
            choice = input("\n请输入选择（1-3）：").strip()
            
            if choice == '1':
                new_time = get_valid_time()
                target_clicks[index] = (new_time, coordinate)
                print(f"已更新时间点：{new_time.strftime('%Y-%m-%d %H:%M:%S')}，坐标保持不变。")
                
            elif choice == '2':
                new_coordinate = get_valid_coordinates()
                target_clicks[index] = (old_time, new_coordinate)
                print(f"已更新坐标：{new_coordinate[0]},{new_coordinate[1]}，时间保持不变。")
                
            elif choice == '3':
                new_time = get_valid_time()
                new_coordinate = get_valid_coordinates()
                target_clicks[index] = (new_time, new_coordinate)
                print(f"已更新时间点：{new_time.strftime('%Y-%m-%d %H:%M:%S')}，坐标：{new_coordinate[0]},{new_coordinate[1]}")
                
            else:
                print("无效选项，请重新输入。")
                
        else:
            print("无效的索引值。")
    except ValueError:
        print("请输入有效的数字。")

def run_scheduler(target_clicks):
    """运行定时点击程序"""
    if not target_clicks:
        print("没有设置任何时间点，程序退出。")
        return
        
    print("\n程序开始运行，按 Ctrl+C 停止程序。")
    print("点击后会自动更新为明天同一时间点。")
    
    try:
        while True:
            current_time = datetime.now()
            
            # 检查是否有时间点已到
            for i, (time_obj, coordinate) in enumerate(target_clicks):
                if current_time >= time_obj:
                    x, y = coordinate
                    
                    # 点击
                    pyautogui.click(x, y)
                    print(f"已点击：{current_time.strftime('%Y-%m-%d %H:%M:%S')} 在坐标 {x},{y}")
                    
                    # 更新时间为明天的同一时间点
                    tomorrow = current_time + timedelta(days=1)
                    new_target_time = time_obj.replace(
                        year=tomorrow.year,
                        month=tomorrow.month,
                        day=tomorrow.day
                    )
                    target_clicks[i] = (new_target_time, coordinate)
                    
                    # 保存更新后的时间点
                    save_scheduled_clicks(target_clicks)
            
            # 等待1秒
            time.sleep(1)
            
    except KeyboardInterrupt:
        print("\n程序已停止。")
        save_scheduled_clicks(target_clicks)

def main():
    """主程序"""
    # 加载已保存的任务
    target_clicks = load_scheduled_clicks()
    
    while True:
        print("\n" + "="*50)
        print("定时点击程序")
        print("="*50)
        print("1. 添加指定时间")
        print("2. 删除指定时间")
        print("3. 查看所有时间")
        print("4. 编辑指定时间")
        print("5. 开始运行程序")
        print("6. 清空所有时间")
        print("7. 退出程序")
        
        choice = input("\n请输入选项（1-7）：").strip()
        
        if choice == '1':
            add_time_point(target_clicks)
            save_scheduled_clicks(target_clicks)
            
        elif choice == '2':
            delete_time_point(target_clicks)
            save_scheduled_clicks(target_clicks)
            
        elif choice == '3':
            view_target_times(target_clicks)
            
        elif choice == '4':
            edit_time_point(target_clicks)
            save_scheduled_clicks(target_clicks)
            
        elif choice == '5':
            run_scheduler(target_clicks)
            
        elif choice == '6':
            confirm = input("确定要清空所有时间点吗？(y/n)：").strip().lower()
            if confirm == 'y':
                target_clicks.clear()
                save_scheduled_clicks(target_clicks)
                print("已清空所有时间点。")
            else:
                print("操作已取消。")
                
        elif choice == '7':
            print("退出程序。")
            break
            
        else:
            print("无效选项，请重新输入。")

if __name__ == "__main__":
    main()