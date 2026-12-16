#!/usr/bin/env bash
cd "$(dirname "$0")"
node server.js "${1:-8080}"
