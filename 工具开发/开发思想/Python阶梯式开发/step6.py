import random
class Slime:
    def __init__(self, trail, mark):
        self.__position = 0
        self.__trail = trail
        self.__mark = mark
    def run(self):
        self.__position += random.randint(-1, 3)
        print(self.__trail * self.__position + self.__mark)
    @property
    def position(self):
        return self.__position
    @property
    def mark(self):
        return self.__mark

runner_settings = [
    ("=", "○"),
    ("-", "☆"),
]
runners = [Slime(trail, mark) for trail, mark in runner_settings]

while True:
    print("--------------------")
    for runner in runners:
        runner.run()
    winners = []
    for runner in runners:
        if runner.position > 10:
            winners.append(runner)
    if winners:
        break
#################################################
print("--------------------")
print("Winner!")
for winner in winners:
    print(winner.mark)
#################################################