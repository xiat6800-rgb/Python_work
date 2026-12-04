class Car:
    def __init__(self, make, model, year):
        self.make = make
        self.model = model
        self.year = year
        self.battery_size = 75  # in kWh
        self.range_per_charge = 240  # in miles

    def describe_battery(self):
        return f"This car has a {self.battery_size}-kWh battery."

    def get_range(self):
        return f"This car can go approximately {self.range_per_charge} miles on a full charge."

    def charge(self):
        return "The car is now charging."
class ElectricCar(Car):
    def __init__(self, make, model, year):
        super().__init__(make, model, year)
        self.battery_size = 100  # in kWh
        self.range_per_charge = 300  # in miles
        self.charging_statudefs = "Not charging"
    def describe_battery(self):
        return f"This electric car has a {self.battery_size}-kWh battery."
    def get_range(self):
        return f"This electric car can go approximately {self.range_per_charge} miles on a full charge."
    def charge(self):
        self.charging_statudefs = "Charging"
        return "The electric car is now charging."
        
    