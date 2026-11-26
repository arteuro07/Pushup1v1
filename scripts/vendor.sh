#!/usr/bin/env bash
# Copie les bibliothèques et le modèle dans public/vendor : le téléphone les charge depuis le site lui-même.
set -euo pipefail
cd "$(dirname "$0")/.."
V=public/vendor
rm -rf "$V" && mkdir -p "$V/mediapipe/wasm"
cp node_modules/@mediapipe/tasks-vision/vision_bundle.mjs "$V/mediapipe/"
cp node_modules/@mediapipe/tasks-vision/wasm/* "$V/mediapipe/wasm/"
cp node_modules/three/build/three.module.js "$V/"
curl -fsSL --retry 3 -o "$V/mediapipe/pose_landmarker_lite.task" \
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
# Un modèle .task est une archive zip : on refuse de publier un fichier vide ou une page d'erreur.
[ "$(head -c 2000 "$V/mediapipe/pose_landmarker_lite.task" | grep -ac 'PK')" -gt 0 ] || { echo "Modèle invalide"; exit 1; }
ls -lR "$V"
