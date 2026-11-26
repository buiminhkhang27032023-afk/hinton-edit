@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Hinton Edit - dong cua so nay de tat app
".venv\Scripts\python.exe" run.py
