#!/usr/bin/env python3
"""
Verifies exact Python 3.x terminal outputs and tracebacks used in src/data/videoScenes.ts.
Run: python3 scripts/verify_python_outputs.py
"""
import io
import contextlib
import math
import random
import traceback


def capture_exec(code: str, fake_inputs: list[str] | None = None) -> tuple[str, str | None]:
    buf = io.StringIO()
    inputs = iter(fake_inputs or [])
    env: dict = {}

    def fake_input(prompt: str = "") -> str:
        val = next(inputs, "")
        buf.write(f"{prompt}{val}\n")
        return val

    env["input"] = fake_input
    try:
        with contextlib.redirect_stdout(buf):
            exec(compile(code, "main.py", "exec"), env)
        return buf.getvalue(), None
    except BaseException as exc:
        tb_lines = traceback.format_exception(type(exc), exc, exc.__traceback__)
        return buf.getvalue(), "".join(tb_lines)


def main() -> None:
    checks = [
        ("1.1", 'print("Привет!")\nprint("Это вторая строка")', None),
        ("1.2", 'print("Привет,", "Маша")\nprint(1, 2, 3, sep="-")\nprint("без переноса", end="")\nprint()', None),
        ("1.3", 'name = input("Как тебя зовут? ")\nprint("Привет,", name)', ["Маша"]),
        ("2.3_err", 'int("abc")', None),
        ("2.4_err", '"5" + 5', None),
        ("3.3_err", 'x = 5\nx++', None),
        ("3.3_noop", 'x = 5\n++x\nprint(x)', None),
        ("5.3", 'print(list(range(2, 7)))', None),
        ("6.5_err", 'a = [1, 2, 3]\nprint(a[3])', None),
        ("7.1_err", 'point = (3, 5)\npoint[0] = 7', None),
        ("8.3_err", 'go()\ndef go():\n    pass', None),
        ("8.5_err", 'steps = 0\ndef step():\n    steps += 1\nstep()', None),
        ("9.1_rand", 'import math, random\nrandom.seed(42)\nprint(math.sqrt(16))\nprint(random.randint(1, 6))', None),
    ]

    for label, code, fake_in in checks:
        out, err = capture_exec(code, fake_in)
        print(f"=== {label} ===")
        if out:
            print(out.rstrip("\n"))
        if err:
            lines = [ln for ln in err.strip().splitlines() if ln.strip()]
            # Print last 2 relevant lines
            print("\n".join(lines[-2:]))


if __name__ == "__main__":
    main()
