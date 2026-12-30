#!/usr/bin/env bash
set -u
cmd=${1:-}; v=${2:-}; res=${3:-}
S=$GITHUB_STEP_SUMMARY
case "$cmd" in
reach)
  echo "### reach" >> "$S"
  for u in "https://www.genrank.com/api/v2/regions?language=ko" "https://www.data.go.kr/data/15067528/fileData.do" "https://tiles.openfreemap.org/styles/liberty"; do
    echo "- $u : $(curl -s -o /dev/null -m 40 -w '%{http_code} %{time_total}s' "$u" || echo fail)" >> "$S"
  done
  j=$(curl -s -m 40 -G "https://www.data.go.kr/tcs/dss/selectFileDataDownload.do" -H "X-Requested-With: XMLHttpRequest" --data-urlencode "recommendDataYn=Y" --data-urlencode "publicDataPk=15067528" --data-urlencode "publicDataDetailPk=uddi:ed6af349-4869-4c9a-82e1-82ecc32c686e")
  ids=$(printf '%s' "$j" | python3 -c "import sys,json
d=json.loads(sys.stdin.read())
d=json.loads(d) if isinstance(d,str) else d
print(d.get('atchFileId',''),d.get('fileDetailSn',''))" 2>/dev/null || true)
  a=${ids%% *}; n=${ids##* }
  echo "- file id: ${a:-none} ${n:-}" >> "$S"
  if [ -n "$a" ]; then
    lim=$(curl -s -m 40 -X POST "https://www.data.go.kr/cmm/cmm/check-limit.json" -H "X-Requested-With: XMLHttpRequest" -d "atchFileId=$a" -d "fileDetailSn=$n")
    echo "- check-limit: $lim" >> "$S"
    if printf '%s' "$lim" | grep -Eq '"needCaptcha" *: *false'; then
      r=$(curl -s -m 300 -o bus.csv -w '%{http_code} %{size_download}B %{time_total}s' "https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=$a&fileDetailSn=$n&dataNm=bus")
      echo "- download: $r lines=$(wc -l < bus.csv)" >> "$S"
    fi
  fi ;;
make)
  python3 tools/make_site.py "$v" out
  echo "- $v: files=$(find out -type f | wc -l) bytes=$(du -sb out | cut -f1)" >> "$S"
  date +%s > /tmp/t0 ;;
mark) date +%s > /tmp/t1 ;;
done)
  now=$(date +%s)
  echo "- $v: upload $(( $(cat /tmp/t1) - $(cat /tmp/t0) ))s, deploy $(( now - $(cat /tmp/t1) ))s, outcome=$res" >> "$S" ;;
esac
