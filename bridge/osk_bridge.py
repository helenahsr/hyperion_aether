import ctypes
from ctypes import wintypes
import os
import sys
import threading
import time

sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")

ULONG_PTR = ctypes.c_size_t
INPUT_MOUSE = 0
INPUT_KEYBOARD = 1

KEYEVENTF_KEYUP = 0x0002
KEYEVENTF_UNICODE = 0x0004

MOUSEEVENTF_MOVE = 0x0001
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_RIGHTDOWN = 0x0008
MOUSEEVENTF_RIGHTUP = 0x0010
MOUSEEVENTF_WHEEL = 0x0800


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class HARDWAREINPUT(ctypes.Structure):
    _fields_ = [
        ("uMsg", wintypes.DWORD),
        ("wParamL", wintypes.WORD),
        ("wParamH", wintypes.WORD),
    ]


class _INPUTunion(ctypes.Union):
    _fields_ = [
        ("mi", MOUSEINPUT),
        ("ki", KEYBDINPUT),
        ("hi", HARDWAREINPUT),
    ]


class INPUT(ctypes.Structure):
    _fields_ = [
        ("type", wintypes.DWORD),
        ("union", _INPUTunion),
    ]


class XINPUT_GAMEPAD(ctypes.Structure):
    _fields_ = [
        ("wButtons", ctypes.c_uint16),
        ("bLeftTrigger", ctypes.c_ubyte),
        ("bRightTrigger", ctypes.c_ubyte),
        ("sThumbLX", ctypes.c_int16),
        ("sThumbLY", ctypes.c_int16),
        ("sThumbRX", ctypes.c_int16),
        ("sThumbRY", ctypes.c_int16),
    ]


class XINPUT_STATE(ctypes.Structure):
    _fields_ = [
        ("dwPacketNumber", ctypes.c_uint32),
        ("Gamepad", XINPUT_GAMEPAD),
    ]


user32 = ctypes.windll.user32
SendInput = user32.SendInput
SendInput.argtypes = (wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int)
SendInput.restype = wintypes.UINT

try:
    user32.SetProcessDpiAwarenessContext.argtypes = (ctypes.c_void_p,)
    user32.SetProcessDpiAwarenessContext.restype = wintypes.BOOL
    user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
except Exception:
    try:
        user32.SetProcessDPIAware()
    except Exception:
        pass


class POINT(ctypes.Structure):
    _fields_ = [("x", wintypes.LONG), ("y", wintypes.LONG)]


class RECT(ctypes.Structure):
    _fields_ = [
        ("left", wintypes.LONG),
        ("top", wintypes.LONG),
        ("right", wintypes.LONG),
        ("bottom", wintypes.LONG),
    ]


class MONITORINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("rcMonitor", RECT),
        ("rcWork", RECT),
        ("dwFlags", wintypes.DWORD),
    ]


user32.GetForegroundWindow.restype = wintypes.HWND
user32.MonitorFromPoint.argtypes = (POINT, wintypes.DWORD)
user32.MonitorFromPoint.restype = wintypes.HMONITOR
user32.MonitorFromWindow.argtypes = (wintypes.HWND, wintypes.DWORD)
user32.MonitorFromWindow.restype = wintypes.HMONITOR
user32.GetMonitorInfoW.argtypes = (wintypes.HMONITOR, ctypes.POINTER(MONITORINFO))
user32.GetMonitorInfoW.restype = wintypes.BOOL

parked_pos = None


def get_monitor_rect(hmon):
    mi = MONITORINFO()
    mi.cbSize = ctypes.sizeof(MONITORINFO)
    if hmon and user32.GetMonitorInfoW(hmon, ctypes.byref(mi)):
        return mi.rcMonitor
    return RECT(0, 0, user32.GetSystemMetrics(0), user32.GetSystemMetrics(1))


def park_cursor():
    global parked_pos
    pt = POINT()
    user32.GetCursorPos(ctypes.byref(pt))
    rect = get_monitor_rect(user32.MonitorFromPoint(pt, 2))
    parked_pos = (rect.right - 1, rect.bottom - 1)
    user32.SetCursorPos(parked_pos[0], parked_pos[1])


def restore_cursor():
    global parked_pos
    pt = POINT()
    user32.GetCursorPos(ctypes.byref(pt))
    cur_rect = get_monitor_rect(user32.MonitorFromPoint(pt, 2))

    at_parked = (
        parked_pos is not None
        and abs(pt.x - parked_pos[0]) <= 5
        and abs(pt.y - parked_pos[1]) <= 5
    )
    at_corner = pt.x >= cur_rect.right - 5 and pt.y >= cur_rect.bottom - 5

    if at_parked or at_corner:
        hwnd = user32.GetForegroundWindow()
        hmon = user32.MonitorFromWindow(hwnd, 2) if hwnd else user32.MonitorFromPoint(pt, 2)
        rect = get_monitor_rect(hmon)
        user32.SetCursorPos((rect.left + rect.right) // 2, (rect.top + rect.bottom) // 2)
    parked_pos = None

VK_MAP = {
    "BACKSPACE": 0x08,
    "TAB": 0x09,
    "ENTER": 0x0D,
    "ESCAPE": 0x1B,
    "SPACE": 0x20,
}


def send_unicode(char):
    code = ord(char)
    down = INPUT(type=INPUT_KEYBOARD, union=_INPUTunion(ki=KEYBDINPUT(0, code, KEYEVENTF_UNICODE, 0, 0)))
    up = INPUT(type=INPUT_KEYBOARD, union=_INPUTunion(ki=KEYBDINPUT(0, code, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP, 0, 0)))
    SendInput(2, (INPUT * 2)(down, up), ctypes.sizeof(INPUT))


def send_vk(name):
    vk = VK_MAP.get(name)
    if not vk:
        return
    down = INPUT(type=INPUT_KEYBOARD, union=_INPUTunion(ki=KEYBDINPUT(vk, 0, 0, 0, 0)))
    up = INPUT(type=INPUT_KEYBOARD, union=_INPUTunion(ki=KEYBDINPUT(vk, 0, KEYEVENTF_KEYUP, 0, 0)))
    SendInput(2, (INPUT * 2)(down, up), ctypes.sizeof(INPUT))


def mouse_move(dx, dy):
    inp = INPUT(type=INPUT_MOUSE, union=_INPUTunion(mi=MOUSEINPUT(dx, dy, 0, MOUSEEVENTF_MOVE, 0, 0)))
    SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))


def mouse_button(flag):
    inp = INPUT(type=INPUT_MOUSE, union=_INPUTunion(mi=MOUSEINPUT(0, 0, 0, flag, 0, 0)))
    SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))


def mouse_wheel(delta):
    inp = INPUT(type=INPUT_MOUSE, union=_INPUTunion(mi=MOUSEINPUT(0, 0, delta & 0xFFFFFFFF, MOUSEEVENTF_WHEEL, 0, 0)))
    SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))


def normalize_stick(val, deadzone=7500):
    if abs(val) < deadzone:
        return 0.0
    sign = 1.0 if val > 0 else -1.0
    mag = (abs(val) - deadzone) / (32767.0 - deadzone)
    return sign * (mag ** 1.8)


def load_xinput():
    for dll in ("xinput1_4.dll", "xinput1_3.dll", "xinput9_1_0.dll"):
        try:
            lib = ctypes.WinDLL(dll)
            lib.XInputGetState.argtypes = (wintypes.DWORD, ctypes.POINTER(XINPUT_STATE))
            lib.XInputGetState.restype = wintypes.DWORD
            return lib
        except OSError:
            continue
    return None


osk_active = False
mouse_active = False


def stdin_listener():
    global osk_active, mouse_active
    for raw_line in sys.stdin:
        line = raw_line.rstrip("\r\n")
        if line == "ACTIVE 1":
            osk_active = True
        elif line == "ACTIVE 0":
            osk_active = False
        elif line == "MOUSE 1":
            mouse_active = True
            restore_cursor()
        elif line == "MOUSE 0":
            mouse_active = False
            park_cursor()
        elif line.startswith("CHAR "):
            text = line[5:]
            for ch in text:
                send_unicode(ch)
        elif line.startswith("VK "):
            send_vk(line[3:])
    os._exit(0)


def emit(cmd):
    sys.stdout.write(cmd + "\n")
    sys.stdout.flush()


def main():
    threading.Thread(target=stdin_listener, daemon=True).start()

    xinput = load_xinput()
    if not xinput:
        while True:
            time.sleep(1)

    state = XINPUT_STATE()
    osk_combo_held = False
    mouse_combo_held = False
    prev_buttons = 0
    last_dir_time = 0.0
    DIR_COOLDOWN = 0.14
    DEADZONE = 16000

    acc_x = 0.0
    acc_y = 0.0
    acc_scroll = 0.0
    left_down = False
    right_down = False

    BTN_ACTIONS = [
        (0x1000, "A"),
        (0x2000, "B"),
        (0x4000, "X"),
        (0x8000, "Y"),
        (0x0100, "LB"),
        (0x0200, "RB"),
        (0x0010, "START"),
    ]

    while True:
        connected = False
        for idx in range(4):
            if xinput.XInputGetState(idx, ctypes.byref(state)) == 0:
                connected = True
                break

        if connected:
            gp = state.Gamepad
            buttons = gp.wButtons

            # L3 + R3 abre/fecha o Teclado Virtual
            osk_combo = bool((buttons & 0x0040) and (buttons & 0x0080))
            if osk_combo and not osk_combo_held:
                osk_combo_held = True
                emit("TOGGLE")
            elif not osk_combo:
                osk_combo_held = False

            # Back (Select/View) + Start abre/fecha o Modo Mouse
            mouse_combo = bool((buttons & 0x0020) and (buttons & 0x0010))
            if mouse_combo and not mouse_combo_held:
                mouse_combo_held = True
                emit("MOUSE_TOGGLE")
            elif not mouse_combo:
                mouse_combo_held = False

            # Garante que os cliques sejam soltos ao desativar o mouse ou abrir o teclado
            if (not mouse_active or osk_active) and (left_down or right_down):
                if left_down:
                    mouse_button(MOUSEEVENTF_LEFTUP)
                    left_down = False
                if right_down:
                    mouse_button(MOUSEEVENTF_RIGHTUP)
                    right_down = False

            if osk_active and not osk_combo and not mouse_combo:
                now = time.monotonic()

                up = (buttons & 0x0001) or (gp.sThumbLY > DEADZONE)
                down = (buttons & 0x0002) or (gp.sThumbLY < -DEADZONE)
                left = (buttons & 0x0004) or (gp.sThumbLX < -DEADZONE)
                right = (buttons & 0x0008) or (gp.sThumbLX > DEADZONE)

                if now - last_dir_time >= DIR_COOLDOWN:
                    if up:
                        emit("UP")
                        last_dir_time = now
                    elif down:
                        emit("DOWN")
                        last_dir_time = now
                    elif left:
                        emit("LEFT")
                        last_dir_time = now
                    elif right:
                        emit("RIGHT")
                        last_dir_time = now

                newly_pressed = buttons & ~prev_buttons
                for mask, name in BTN_ACTIONS:
                    if newly_pressed & mask:
                        emit(name)

            elif mouse_active and not osk_active and not osk_combo and not mouse_combo:
                # Movimento do cursor (Analógico Esquerdo)
                mx = normalize_stick(gp.sThumbLX, deadzone=7500)
                my = normalize_stick(gp.sThumbLY, deadzone=7500)
                if mx != 0.0 or my != 0.0:
                    acc_x += mx * 18.0
                    acc_y += -my * 18.0
                    dx = int(acc_x)
                    dy = int(acc_y)
                    if dx != 0 or dy != 0:
                        mouse_move(dx, dy)
                        acc_x -= dx
                        acc_y -= dy
                else:
                    acc_x = 0.0
                    acc_y = 0.0

                # Scroll vertical (Analógico Direito)
                sy = normalize_stick(gp.sThumbRY, deadzone=9000)
                if sy != 0.0:
                    acc_scroll += sy * 18.0
                    if abs(acc_scroll) >= 60:
                        step = 60 if acc_scroll > 0 else -60
                        mouse_wheel(step)
                        acc_scroll -= step
                else:
                    acc_scroll = 0.0

                # Clique Esquerdo (A ou RT) e Direito (X ou LT)
                want_left = bool((buttons & 0x1000) or (gp.bRightTrigger > 120))
                want_right = bool((buttons & 0x4000) or (gp.bLeftTrigger > 120))

                if want_left and not left_down:
                    mouse_button(MOUSEEVENTF_LEFTDOWN)
                    left_down = True
                elif not want_left and left_down:
                    mouse_button(MOUSEEVENTF_LEFTUP)
                    left_down = False

                if want_right and not right_down:
                    mouse_button(MOUSEEVENTF_RIGHTDOWN)
                    right_down = True
                elif not want_right and right_down:
                    mouse_button(MOUSEEVENTF_RIGHTUP)
                    right_down = False

            prev_buttons = buttons

        time.sleep(0.014)


if __name__ == "__main__":
    main()