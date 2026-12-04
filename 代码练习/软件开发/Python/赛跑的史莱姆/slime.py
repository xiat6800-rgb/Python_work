import random
class Slime:
    def __init__(self,trail,mark):
        self.__position=0
        self.__trail=trail
        self.__mark=mark
    def run(self):
        movement=random.randint(-1,3)
        self.__position+=movement
        print(self.__trail*self.__position+self.__mark)
    @property
    def position(self):
        return self.__position
    @property
    def mark(self):
        return self.__mark