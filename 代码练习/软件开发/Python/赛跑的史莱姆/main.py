import time
from slime import Slime

runner_settings=[("=","o"),("-","★"),]
runners=[Slime(trail,mark) for trail,mark in runner_settings]

def show_runners():
    print("[List of runners]")
    for number,runner in enumerate(runners,start=1):
        print(f"No.{number}:{runner.mark}")

def get_bet():
    while True:
        print("[bet]")
        use_input=input("No:")
        try:
            number=int(use_input)
        except ValueError:
            continue
        if 1<=number<=len(runners):
            return number

def countdown():
    print("[On your mark]")
    for number in range(3,0,-1):
        print(number,end="",flush=True)
        time.sleep(1)
        print("Go")

def race():
    while True:
        print("-------------------")
        for runner in runners:
            runner.run()
            time.sleep(0,1)
        winners=[
            runner
            for runner in runners
            if runner.position>10
        ]
        if winners:
            return winners

def show_result(bet_number,winners):
    print("--------------")
    print("Winner!")
    for winner in winners:
        print(winner.mark)
    ber_number=runners[bet_number-1]
    print(f"You bet on {bet_number.mark}")
    if bet_number in winners:
        print("You win!")
    else:
        print("You lose!")

def main():
    show_runners()
    bet_number=get_bet()
    countdown()
    winners=race()
    show_result(bet_number,winners)
if __name__=="__main__":
    main()