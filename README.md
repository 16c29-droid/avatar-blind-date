# Avatar Blind Date

모바일 스마트폰 화면 크기에 딱 맞는 1:1 버츄얼 아바타 소개팅 웹앱을 만들어줘.

첫 화면: 닉네임과 MBTI를 입력하고, 머리색, 눈 모양, 악세서리(고양이 귀, 안경 등)를 버튼으로 골라 나만의 귀여운 2D SVG 캐릭터 아바타를 꾸미는 화면을 만들어줘.

대기 화면: '소개팅 시작하기' 버튼을 누르면 대기열에 들어가고, 다른 사람과 2명이 모이면 자동으로 1:1 대화방으로 이동하게 Supabase를 연결해서 만들어줘.

대화방 화면: 화상통화처럼 상단에는 상대방의 큰 아바타 화면과 오른쪽 위 작은 내 아바타 화면을 배치하고, 하단에는 실시간 채팅창을 만들어줘. 채팅 메시지가 Supabase Realtime으로 실시간 전송되게 해줘. 그리고 3분 뒤에 각자 o,x가 나오고 둘다 o를 선택하면 서로의 얼굴이 공개되며 인스타 아이디를 교환할 수 있게 하고 한명이라도 x를 누르면 소개팅이 종료되게 만들어줘

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://avatar-blind-date.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/0cca8777-9e63-4b39-a94c-9aa26a67c1dd).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Running everything on one computer

To run the app, its database and HTTPS for phones on a single machine (no Lovable Cloud),
for example at an event, see [`local-server/README.md`](local-server/README.md).
