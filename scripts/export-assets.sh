#!/bin/bash
# One-time export of the chapters' photos, sounds and clips from Andrew's Immich server into public/media.
# The results are committed, so you only need this to re-export or to add a chapter.
#
#   IMMICH_URL=https://photos.example.com/api IMMICH_API_KEY_FILE=~/key.txt scripts/export-assets.sh [1|2]
#
# With no argument it exports both chapters.
#
# Uses only tools built into macOS (curl, sips, swift with AVFoundation). Photos come from Immich's
# "preview" size, which has no EXIF location, and media.swift strips location from audio and video.
set -euo pipefail
cd "$(dirname "$0")/.."

IMMICH_URL=${IMMICH_URL:-https://photos.andrewmacheret.com/api}
KEY_FILE=${IMMICH_API_KEY_FILE:-$HOME/ws/.immich-apikey.txt}
OUT=public/media
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT/photos" "$OUT/sounds" "$OUT/clips"

fetch() { # <asset id> <path under the API> <out file>
  curl -sf -H "x-api-key: $(cat "$KEY_FILE")" "$IMMICH_URL/assets/$1/$2" -o "$3"
}

CHAPTER=${1:-all}
photos() { # reads "name id" lines on stdin
  while read -r name id; do
    [ -z "$name" ] && continue
    fetch "$id" "thumbnail?size=preview" "$TMP/$name.jpg"
    sips -Z 1600 -s format jpeg -s formatOptions 50 "$TMP/$name.jpg" --out "$OUT/photos/$name.jpg" >/dev/null
    echo "photo $name"
  done
}

if [ "$CHAPTER" != 2 ]; then
# scene name -> Immich asset id (album "Power trip", 2026-05-03)
PHOTOS="
chalet-sign 42f04fe2-25f5-432e-b7e4-c6229d2beab0
chalet-carving daec20a0-dc4f-4712-840a-1367af25fe65
chalet-windchime 82c0afe5-bde3-4844-8f52-43b979eefbf0
chalet-gazebo 63bdc27a-59c9-4738-a5c7-1b69a45be4e7
chalet-selfie cf461526-f6f2-46d8-953f-313b4cfd29ce
tunnel-graffiti 4618b730-1e56-4128-9702-bcc9c01f3d7d
trail-creek deef8e32-6079-495a-bed7-f38f88431973
trail-waterfall 70e8848a-51cf-4ea7-996f-ded519f95237
trail-boardwalk e29428a8-0032-4ef8-9fcd-7af86d3bbd02
tunnel-rock ed455812-2418-465b-88a9-44af06323c61
tunnel-timber 23332c8a-fc84-4f53-b87d-245be84a0f63
trail-trestle 569bdbd9-23b4-4928-bccd-15e01108d464
trail-trillium-pink 2ae97c9e-af67-4bc0-8554-ff1859386393
trail-trillium-white da757615-c6f5-4a11-a2d8-4133218b8e46
call-your-mom 2694273c-8aa5-4048-959d-945e55b1c266
trail-overlook e9fecec1-19f6-45e7-9302-a1583fde0eaf
trail-squirrel 113c9d77-22bc-4d1d-aed1-e9a15a67b942
snowshed-outside ecff1ba3-d86f-415a-a326-4fb13dfce030
trail-skunk-cabbage a9521ceb-81da-462b-842d-734c038aa825
tunnel-entrance 6a98f8e4-e96f-4c9d-a992-abf700ed4cdf
snowshed-inside d1434b2b-923e-4801-8bfa-b148d3c6ab4b
tunnel-broken 17a8e036-a208-46c3-803f-3b00f677f790
tunnel-flooded 9654857b-7db6-49ae-a5f1-f180cf076254
trail-snake cd36d9a9-dc96-4a29-8838-b0d4053a167d
"
echo "$PHOTOS" | photos

# The original selfie videos behind the "Mom Mom Mom" highlight reel (Sweet Karen of Mine).
SASQUATCH=bfa4dfb7-057d-4791-86df-16e12058a42f
TRESTLE=14784a0e-9951-4aa3-a07c-a1f22105fef5
CABOOSE=d9dd01e4-b561-466d-bdac-5c588fa3835c
for id in $SASQUATCH $TRESTLE $CABOOSE; do fetch "$id" original "$TMP/$id.mp4"; done
media() { swift scripts/media.swift "$@" 2>/dev/null; }

media video "$TMP/$SASQUATCH.mp4" "$OUT/clips/sasquatch.mp4" 0 2.3
media video "$TMP/$TRESTLE.mp4" "$OUT/clips/trestle.mp4" 0 1.8
media video "$TMP/$CABOOSE.mp4" "$OUT/clips/caboose.mp4" 0 1.75
# Each "Mom" from the Sasquatch clip. mom-2 is the cleanest, so the game pitch-shifts it for notes.
media audio "$TMP/$SASQUATCH.mp4" "$OUT/sounds/mom-1.m4a" 0.26 0.48
media audio "$TMP/$SASQUATCH.mp4" "$OUT/sounds/mom-2.m4a" 0.74 0.46
media audio "$TMP/$SASQUATCH.mp4" "$OUT/sounds/mom-3.m4a" 1.22 0.98
media audio "$TMP/$TRESTLE.mp4" "$OUT/sounds/mom-trestle.m4a" 0 1.76
# The caboose scene is a frame of the caboose selfie video (there's no photo of it).
media frame "$TMP/$CABOOSE.mp4" "$TMP/caboose.jpg" 0.05 1920
sips -Z 1600 -s format jpeg -s formatOptions 50 "$TMP/caboose.jpg" --out "$OUT/photos/caboose.jpg" >/dev/null
echo "clips and sounds done"
fi

if [ "$CHAPTER" != 1 ]; then
# Chapter 2 (album "Power trip", 2026-05-04 and 05)
echo "
dryfalls-overlook 096777c7-0d82-40fb-8f44-81c8795342c0
dryfalls-cliffs 9369a62f-7a2f-4641-ae1a-3da3c36d2654
banks-lake-road 774807fb-4150-4637-800c-25248c9adca4
deer-stare 17be91fc-1f7a-44fd-ab5c-290ffa9098b0
deer-walk cb26a9c8-875d-4100-b553-0598a8f50299
gehrke-garden 07223f17-3103-4e33-a1ea-f692b0031940
gehrke-flyer 1c71f091-2d63-43bf-b8c6-bdf305383e5d
gehrke-pinwheel 5b084e5b-5f22-4bcf-9a58-73020725b35f
gehrke-planter 2f526c97-9ee4-490b-ae78-1c9c6085ff67
dam-sign 4e5be525-00c2-49ca-93d1-3611ccfc887b
dam-spillway 891f9f41-a2fe-44ff-bec8-1c045b95c735
canola-lines b5c4f686-639b-4d49-9c4a-150b0f5d5a58
canola-towers 747d64c0-a764-4f5f-8657-b11b3a155db3
" | photos
# Generator hall: public domain HAER photo (Jet Lowe, 1996, Library of Congress HAER WA-139-B-14),
# via Wikimedia Commons. The crop trims the archival border and its handwritten labels.
curl -sfL -A "power-trip-escape-game export" -o "$TMP/generator-hall.jpg" \
  "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/Interior_of_Right_Powerhouse%2C_generator_room%2C_looking_east._-_Columbia_Basin_Project%2C_Grand_Coulee_Dam_Powerplant_Complex%2C_Grand_Coulee%2C_Grant_County%2C_WA_HAER_WASH%2C13-GRACO%2C1B-14.tif/lossy-page1-1920px-thumbnail.tif.jpg"
sips -c 1255 1785 --cropOffset 80 40 "$TMP/generator-hall.jpg" --out "$TMP/generator-hall-crop.jpg" >/dev/null
sips -Z 1600 -s format jpeg -s formatOptions 50 "$TMP/generator-hall-crop.jpg" --out "$OUT/photos/generator-hall.jpg" >/dev/null
echo "photo generator-hall"
fi
