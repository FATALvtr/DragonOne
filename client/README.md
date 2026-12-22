# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Configuração da API

Por padrão, o app resolve o endereço da API automaticamente:

- Web e simulador iOS: `http://localhost:3000/api`
- Emulador Android: `http://10.0.2.2:3000/api`
- Android físico e iOS físico na mesma rede: usa o host do servidor de desenvolvimento do Expo (`hostUri`), por exemplo `http://192.168.0.10:3000/api`

O backend escuta em `0.0.0.0:3000` (`PORT` padrão `3000`), então dispositivos na mesma rede podem acessá-lo pelo IP LAN da máquina. Descubra o IP LAN com `ipconfig` (Windows, campo IPv4), `hostname -I` ou `ip addr` (Linux) ou `ipconfig getifaddr en0` (macOS), e libere a porta `3000` no firewall se necessário.

Para sobrescrever o endereço (por exemplo, em dispositivo físico com modo tunnel, porta diferente ou servidor remoto), crie `client/.env` — que é ignorado pelo Git — com a URL completa, incluindo `/api`:

```bash
EXPO_PUBLIC_API_URL=http://192.168.0.10:3000/api
```

Reinicie `npx expo start` após alterar o `.env`. O arquivo `client/.env.example` traz um modelo. Em modo tunnel do Expo, o túnel expõe apenas o Metro; informe `EXPO_PUBLIC_API_URL` explicitamente ou use um túnel/endereço público para o backend.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
