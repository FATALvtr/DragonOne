import { useState } from 'react';
import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AuthShell } from '@/components/game/auth-shell';
import { InlineMessage } from '@/components/game/feedback';
import { FormField } from '@/components/game/form-field';
import { PrimaryButton } from '@/components/game/primary-button';
import { DragonColors } from '@/constants/dragon-theme';
import { useAuth } from '@/context/auth-context';
import { getRequestErrorMessage } from '@/lib/http';

export default function SignUpScreen() {
  const { signUp } = useAuth();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (submitting) {
      return;
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (!trimmedUsername || !trimmedEmail || !senha || !confirmarSenha) {
      setError('Preencha todos os campos.');
      return;
    }

    if (senha !== confirmarSenha) {
      setError('As senhas não coincidem.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      await signUp(trimmedUsername, trimmedEmail, senha);
    } catch (caught) {
      setError(getRequestErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Criar conta"
      subtitle="Comece com um dragão inicial e construa sua ilha."
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Já tem uma conta?</Text>
          <Link href="/sign-in" style={styles.link}>
            Entrar
          </Link>
        </View>
      }
    >
      <FormField
        label="NOME DE TREINADOR"
        value={username}
        onChangeText={setUsername}
        placeholder="Mínimo de 3 caracteres"
        autoCapitalize="none"
        autoComplete="username"
        returnKeyType="next"
        editable={!submitting}
        testID="sign-up-username"
      />
      <FormField
        label="E-MAIL"
        value={email}
        onChangeText={setEmail}
        placeholder="voce@exemplo.com"
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="next"
        editable={!submitting}
        testID="sign-up-email"
      />
      <FormField
        label="SENHA"
        value={senha}
        onChangeText={setSenha}
        placeholder="Mínimo de 8 caracteres"
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="next"
        editable={!submitting}
        testID="sign-up-password"
      />
      <FormField
        label="CONFIRMAR SENHA"
        value={confirmarSenha}
        onChangeText={setConfirmarSenha}
        placeholder="Repita a senha"
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={() => {
          void handleSubmit();
        }}
        editable={!submitting}
        testID="sign-up-confirm-password"
      />
      {error ? <InlineMessage tone="error" message={error} /> : null}
      <PrimaryButton
        label="CRIAR CONTA"
        onPress={() => {
          void handleSubmit();
        }}
        loading={submitting}
        fullWidth
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  footerText: {
    color: DragonColors.textMuted,
    fontSize: 14,
  },
  link: {
    color: DragonColors.gold,
    fontSize: 14,
    fontWeight: '700',
  },
});
