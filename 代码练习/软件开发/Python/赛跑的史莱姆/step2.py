import random
class Slime:
    def __init__(self):
        self.__position = 0
    def run(self):
        self.__position += random.randint(-1, 3)
        #################################################
        print("=" * self.__position + "○")#1数字が＝に変更する
        #################################################
    @property
    def position(self):
        return self.__position

slime = Slime()

while slime.position <= 10:
    slime.run()