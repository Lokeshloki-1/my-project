import argparse
import asyncio
import getpass
import logging
import sys
from pathlib import Path
from urllib.parse import urlsplit

from . import config
from .config import CAPABILITIES


def pair(args) -> int:
    server = args.server.rstrip("/")
    parts = urlsplit(server)
    if parts.scheme != "https" and not (parts.scheme == "http" and parts.hostname in ("localhost", "127.0.0.1")):
        print("The server address must start with https:// (http is fine only for localhost).")
        return 1
    token = getpass.getpass("Paste the pairing code from the website (it stays hidden): ").strip()
    if not token:
        print("No code given.")
        return 1
    config.save(config.load() | {"server": server, "token": token})
    print("Saved. Start the agent with: python -m mark_agent run")
    return 0


def change(args) -> int:
    cfg = config.load()
    if args.capability == "files" and args.command == "allow":
        folders = [Path(f).expanduser().resolve() for f in args.folder or []]
        if bad := [str(f) for f in folders if not f.is_dir()]:
            print(f"Not a folder: {', '.join(bad)}")
            return 1
        cfg["folders"] = sorted({*cfg["folders"], *map(str, folders)})
        if not cfg["folders"]:
            print("Say which folder, for example: python -m mark_agent allow files --folder ~/Documents")
            return 1
    if args.capability == "files" and args.command == "deny":
        cfg["folders"] = []
    cfg["permissions"][args.capability] = args.command == "allow"
    config.save(cfg)
    return status(args)


def status(_) -> int:
    cfg = config.load()
    print(f"Server: {cfg['server'] or 'not paired'}\nSettings file: {config.path()}\n")
    for name, meaning in CAPABILITIES.items():
        print(f"  {'✔ allowed' if cfg['permissions'][name] else '✘ blocked'}  {name:<10} {meaning}")
    print(f"\nAllowed folders: {', '.join(cfg['folders']) or 'none'}\nAllowed apps: {', '.join(cfg['apps']) or 'none'}")
    return 0


def run(_) -> int:
    from .client import Agent

    if not config.load()["token"]:
        print("Pair this computer first: python -m mark_agent pair --server https://your-mark-server")
        return 1
    try:
        return asyncio.run(Agent().serve())
    except KeyboardInterrupt:
        return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="mark_agent", description="Lets Mark act on this computer, within the permissions you set here.")
    commands = parser.add_subparsers(dest="command", required=True)
    p = commands.add_parser("pair", help="connect this computer to your Mark server")
    p.add_argument("--server", required=True)
    p.set_defaults(go=pair)
    commands.add_parser("run", help="start the agent").set_defaults(go=run)
    commands.add_parser("status", help="show what is allowed").set_defaults(go=status)
    for name in ("allow", "deny"):
        p = commands.add_parser(name, help=f"{name} an ability")
        p.add_argument("capability", choices=CAPABILITIES)
        p.add_argument("--folder", action="append", help="for files: a folder Mark may use (repeatable)")
        p.set_defaults(go=change)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    args = parser.parse_args()
    return args.go(args)


if __name__ == "__main__":
    sys.exit(main())
