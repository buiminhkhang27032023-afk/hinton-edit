@echo off
chcp 65001 >nul
title Cai dat Hinton Edit
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0cai_dat.ps1"
