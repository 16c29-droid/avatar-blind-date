# 이 컴퓨터 한 대로 전부 실행하기 (로컬 서버)

학교 축제처럼 인터넷·Lovable Cloud 없이, 컴퓨터 한 대가 DB와 앱 서버를 모두 맡고
같은 와이파이의 휴대폰들이 접속하는 구성입니다. 실제 서비스 DB(Lovable Cloud)와는 완전히 분리돼 있습니다.

```
휴대폰/PC 브라우저 ──https──▶ Caddy :8443 ─┬─▶ 앱 서버 (운영용 빌드, 127.0.0.1:3000)
                                           └─▶ /sb → 로컬 Supabase (Docker, 127.0.0.1:54321)
```

- **Supabase**: Docker로 띄우는 로컬 Supabase. 스키마는 `drizzle/migrations/`(Lovable이 관리)를 실행할 때 복사해 적용합니다.
- **앱 서버**: `NITRO_PRESET=node-server`로 만든 운영용 빌드를 Bun으로 실행합니다.
- **Caddy**: 휴대폰 카메라는 https에서만 켜지므로 https를 붙이고, 앱과 Supabase를 한 주소로 묶습니다.

## 처음 한 번 설치 (Ubuntu 기준)

```sh
sudo apt-get install -y docker.io && sudo usermod -aG docker "$USER"   # 다시 로그인해야 적용
curl -fsSL https://bun.sh/install | bash                               # Bun
# Supabase CLI, Caddy: GitHub 릴리스의 linux_amd64 실행파일을 ~/.local/bin 에 두면 됩니다.
#   https://github.com/supabase/cli/releases   https://github.com/caddyserver/caddy/releases
```

Live2D 캐릭터까지 쓰려면 모델 파일도 설치합니다(모델 약관상 git에 넣을 수 없어 컴퓨터마다 따로 받습니다).

```sh
python3 scripts/setup-live2d.py --miku ~/다운로드/New1007-RetrynowMiku.zip \
  --miku-sample ~/다운로드/miku_ja.zip   # live2d.com 공식 하츠네 미쿠 샘플
```

## 실행 / 중지

```sh
local-server/start.sh      # DB → 빌드(필요할 때만) → 앱 서버 → https. Ctrl+C로 앱 중지
local-server/stop.sh       # DB 컨테이너까지 중지 (데이터는 남음)
```

실행되면 접속 주소가 출력됩니다.

- 이 컴퓨터: `https://localhost:8443`
- 휴대폰: `https://<이 컴퓨터 IP>:8443` (예: `https://172.16.1.79:8443`)

휴대폰이 접속할 IP를 직접 정하려면 `LAN_IP=192.168.0.10 local-server/start.sh`.

## 이 컴퓨터의 핫스팟으로 진행하기 (추천)

학교 와이파이는 기기끼리의 통신을 막는 경우가 많아서, 이 컴퓨터가 직접 핫스팟을 켜고
휴대폰들이 거기에 붙는 방식이 가장 확실합니다. 핫스팟이 켜져 있으면 `start.sh`가 알아서
핫스팟 주소(보통 `https://10.42.0.1:8443`)로 빌드합니다.

```sh
# 와이파이 카드가 두 개면 하나는 인터넷, 하나는 핫스팟으로 쓸 수 있습니다.
nmcli device wifi hotspot ifname <와이파이 장치> ssid <이름> password <8자 이상>
sudo ufw allow in on <와이파이 장치> to any port 8443 proto tcp   # ufw를 쓰는 경우
```

얼굴 인식 파일(MediaPipe)도 이 컴퓨터가 직접 내려주므로 핫스팟에 인터넷이 없어도 소개팅이 됩니다.
인터넷이 없으면 글꼴만 기본 글꼴로 보입니다.

## 알아둘 점

- **주소는 `https://`까지**: `10.42.0.1:8443`처럼 앞부분을 빼고 입력해도 https로 넘어가지만, 포트(`:8443`)는 꼭 붙여야 합니다.
- **인증서 경고**: Caddy가 만든 자체 인증서라 처음 접속할 때 브라우저가 경고합니다. "고급 → 계속"으로 들어가거나,
  `https://<IP>:8443/local-ca.crt`를 받아 휴대폰에 인증서로 설치하면 경고가 사라집니다.
- **IP가 바뀌면 다시 빌드**: 브라우저가 쓸 Supabase 주소가 빌드에 들어가므로, 와이파이가 바뀌어 IP가 달라지면
  `start.sh`가 알아서 다시 빌드합니다(1분 안팎).
- **데이터 지우기**: `supabase db reset --workdir local-server` (스키마를 다시 적용하고 데이터는 모두 삭제).
- **관리 페이지**: 서버가 켜져 있으면 이 컴퓨터에서 `http://localhost:8090` 을 여세요 (와이파이 IP와 상관없는 주소).
  접속 주소, 서버 상태, 진행 중인 데이트, 결과, 서버 로그를 3초마다 보여 주고, 방을 누르면 그 방의 대화와 셀카를 볼 수 있습니다.
  이 컴퓨터에서만 열립니다. 인스타 아이디는 보여 주지 않습니다.
- **기록 파일**: 채팅은 `local-server/logs/chat/<날짜>.log`, 공개된 셀카는 `local-server/logs/photos/<날짜>/`,
  서버 로그는 `local-server/logs/server.log` 에 5초마다 쌓입니다. DB를 지워도 남고, git에는 올라가지 않습니다.
  참가자의 대화와 얼굴 사진이니, 부스에 "대화와 사진은 운영 기록으로 남습니다" 같은 안내를 붙이고 축제가 끝나면 지우세요.
- **IP가 바뀌면**: `LAN_IP`로 고정하지 않았다면 `start.sh`가 15초마다 주소를 확인해서, 바뀌면 새 주소로 다시 빌드하고 재시작합니다.
  특정 와이파이 카드를 따라가게 하려면 `LAN_IFACE=<장치 이름> local-server/start.sh`. 새 주소는 관리 페이지에 나옵니다.
- **방화벽**: 휴대폰에서 안 열리면 8443 포트가 막혀 있지 않은지 확인하세요 (`sudo ufw allow 8443/tcp`).
- 여기 키들은 Supabase 로컬 개발용 기본값이라 비밀값이 아닙니다. 실제 서비스 키는 쓰지 않습니다.
