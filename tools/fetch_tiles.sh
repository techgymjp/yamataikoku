#!/bin/sh
# 標高タイル(AWS Terrain Tiles / terrarium形式)を tiles/ に取得する
mkdir -p tiles
for x in $(seq 432 453); do for y in $(seq 193 209); do echo "$x $y"; done; done | xargs -P 16 -L1 sh -c '[ -s tiles/$0_$1.png ] || curl -sSf --retry 3 -o tiles/$0_$1.png https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/$0/$1.png'
