#!/usr/bin/env python3
"""Run a probe script on a plugged-in Cardputer and print its replies.

  device.py prep < script > script2    merge frame steps and add sync points
  device.py run <port> < script2       send it, print the S, C, T, X and I replies

The replies must equal what host/build/sim prints for the same script2.
Needs pyserial. PlatformIO's own Python has it.
"""
import sys, time

def prep():
    out, frames, since = [], 0, 0
    def flush():
        nonlocal frames
        if frames: out.append(f"f {frames}")
        frames = 0
    for line in sys.stdin:
        line = line.strip()
        if not line: continue
        if line.startswith("f "):
            frames += int(line[2:])
            continue
        flush()
        out.append(line)
        since = 0 if line[0] in "tsc" else since + len(line) + 12
        if since > 120:  # the device reads serial once per frame; never queue more than this
            out.append("s")
            since = 0
    flush()
    out.append("s")
    print("\n".join(out))

def run(name):
    import serial
    port = serial.Serial()
    port.port, port.baudrate, port.timeout = name, 115200, 30
    port.dtr = port.rts = False
    port.open()
    time.sleep(4)  # opening the port resets the ESP32-S3; wait for it to boot
    port.reset_input_buffer()
    for line in sys.stdin:
        line = line.strip()
        if not line: continue
        port.write((line + "\n").encode())
        if line[0] not in "tscxi": continue
        want = line[0].upper()
        while True:
            got = port.readline().decode(errors="replace").strip()
            if not got: sys.exit(f"no reply to: {line}")
            if got[0] == want:
                print(got, flush=True)
                break

if sys.argv[1] == "prep": prep()
else: run(sys.argv[2])
