// Runs the importer's Python from the local virtual environment (.venv) if present, else `python`.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const venv = process.platform === "win32" ? path.join(".venv", "Scripts", "python.exe") : path.join(".venv", "bin", "python");
const py = existsSync(venv) ? venv : process.platform === "win32" ? "python" : "python3";
const r = spawnSync(py, process.argv.slice(2), { stdio: "inherit" });
process.exit(r.status ?? 1);
