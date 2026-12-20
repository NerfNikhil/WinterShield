"""Stage only runtime source for sam build."""

import shutil
from pathlib import Path

root = Path(__file__).resolve().parent
target = root / "build"
target.mkdir(exist_ok=True)
for name in ["app.py", "planner.py", "field.py", "operations.py"]:
    shutil.copyfile(root / name, target / name)
shutil.copytree(root / "web", target / "web", dirs_exist_ok=True)
print("Runtime staged. Ready for local SAM or cloud build.")
