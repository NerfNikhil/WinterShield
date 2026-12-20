"""Display hosted exercise codes privately, away from screen recordings."""
from getpass import getpass
from types import SimpleNamespace
from operations import USERS, password

if __name__ == "__main__":
    config = SimpleNamespace(KEY=getpass("Hosted DemoKey (hidden): "))
    if len(config.KEY) < 24:
        raise SystemExit("Expected at least 24 characters")
    for user, (name, role, _) in USERS.items():
        print(name, role, password(config, user))
