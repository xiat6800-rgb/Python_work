#slime
import random
class Slime:
    def __init__(self):
        self.__position = 0#位置が0から始まる
    def run(self):
        self.__position += random.randint(-1, 3)#現在の位置をプラス、一定範囲内の乱数を加える
        print(self.__position)#位置の出力
    @property
    def position(self):
        return self.__position#位置の取得
#main
slime = Slime()#スライムクラスのインスタンス化
while slime.position <= 10:
    slime.run()#１０を超えていたらループを終了