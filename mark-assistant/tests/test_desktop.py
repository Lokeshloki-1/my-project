"""Finding the right app. Runs anywhere; the real Windows checks are in test_windows.py."""
import os

import pytest

from server.desktop import belongs_to, find_app, find_file, is_mark

APPS = [(n, n) for n in [
    "Google Chrome", "Chrome Remote Desktop", "Telegram Desktop", "Uninstall Telegram Desktop", "Microsoft Edge", "Notepad", "Notepad++",
    "Word", "WordPad", "Paint", "Paint 3D", "Visual Studio Code", "Visual Studio Installer", "WhatsApp", "File Explorer", "Settings", "Calculator"]]


@pytest.mark.parametrize("said, app", [
    ("Chrome", "Google Chrome"), ("the chrome app", "Google Chrome"), ("Telegram", "Telegram Desktop"), ("teligram desktop", "Telegram Desktop"),
    ("whats app", "WhatsApp"), ("VS Code", "Visual Studio Code"), ("Microsoft Word", "Word"), ("paint", "Paint"), ("notepad", "Notepad"),
    ("notepad++", "Notepad++"), ("file manager", "File Explorer"), ("calc", "Calculator"), ("Photoshop", None), ("", None),
])
def test_right_app_is_found(said, app):
    found = find_app(said, APPS)
    assert (found and found[0]) == app


def test_no_app_is_better_than_a_wrong_one():
    assert find_app("chrome", [("Chrome Remote Desktop", "x")]) is None
    assert find_app("word", [("WordPad", "x")]) is None


@pytest.mark.parametrize("said, title, program, yes", [
    ("Chrome", "Inbox - Google Chrome", "chrome", True), ("Telegram", "Telegram (3)", "telegram", True),
    ("Telegram Desktop", "Anand", "telegram", True), ("Word", "Letter - Word", "winword", True),
    ("Calculator", "Calculator", "applicationframehost", True), ("Notepad", "notes.txt - Notepad", "notepad", True),
    ("Telegram", "Telegram - Google Chrome", "chrome", False), ("Telegram", "Telegram", "explorer", False),
    ("Notepad", "a.txt - Notepad++", "notepad++", False), ("Edge", "Inbox - Google Chrome", "chrome", False),
])
def test_only_the_apps_own_windows_are_closed(said, title, program, yes):
    assert belongs_to(said, title, program) is yes


def test_mark_knows_his_own_window():
    assert is_mark("Mark", "Mark") and is_mark("Mark - Google Chrome", "Mark") and is_mark("Mark and 2 more pages - Personal", "Mark")
    assert not is_mark("Marketing plan - Word", "Mark") and not is_mark("Mark Antony.docx", "Mark")


def test_the_right_file_is_found(tmp_path):
    for age, name in enumerate(["Resume.pdf", "work/resume 2026.docx", "setup.exe", "work/Resume.docx", "photo.jpg"]):
        file = tmp_path / name
        file.parent.mkdir(exist_ok=True)
        file.write_text("x")
        os.utime(file, (1000 + age, 1000 + age))

    def found(words):
        file = find_file(words, [tmp_path])
        return file and file.name

    assert found("resume") == "Resume.docx"  # the newest of the two that fit exactly
    assert found("resume.pdf") == "Resume.pdf" and found("resume 2026") == "resume 2026.docx"
    assert found("salary") is None and found("setup") is None  # programs are never opened
