import random
class Slime:
    def __init__(self):
        self.__position = 0
    def run(self):
        self.__position += random.randint(-1, 3)
        print("=" * self.__position + "○")
    @property
    def position(self):
        return self.__position

#################################################
runners = [Slime(),Slime(),]#1:２匹スライム #4:リストで管理する
#################################################

#################################################
while True:
    print("--------------------")#３：１ターンごとに枠
    for runner in runners:
        runner.run()
    finished = False
    for runner in runners:
        if runner.position > 10:
            finished = True#４：10を超えたら終了
    if finished:
        break#2：10を超えたスライムがいればループを終了
#################################################