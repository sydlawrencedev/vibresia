---
name: dogfood-testing
title: Exploratory testing
version: 1.0.0
description: Black-box exploratory testing of the running app, with video, console errors and a running issue log.
requires:
  agents:
    - test-manager
  skills:
    - dogfood
    - picky-tester
questions:
  - id: target_url
    prompt: "What is the running app's address?"
    default: "http://localhost:3000"
---

Run exploratory testing on Vibresia using the dogfood methodology: interactive testing with Playwright video/screenshots, console error checking, and incremental issue documentation. Target: http://localhost:3000.

Fix any issues that crop up. Delegate to any of the agents/ where relevant.
