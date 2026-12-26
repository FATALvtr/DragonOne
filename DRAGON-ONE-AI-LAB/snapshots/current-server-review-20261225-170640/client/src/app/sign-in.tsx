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

export default function SignInScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (submitting) {
      return;
    }

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !senha) {
      setError('Informe e-mail e senha para entrar.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      await signIn(trimmedEmail, senha);
    } catch (caught) {
      setError(getRequestErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Entrar"
      subtitle="Acesse sua conta para cuidar dos seus dragões."
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Ainda não tem conta?</Text>
          <Link href="/sign-up" style={styles.link}>
            Criar conta
          </Link>
        </View>
      }
    >
      <FormField
        label="E-MAIL"
        value={email}
        onChangeText={setEmail}
        placeholder="voce@exemplo.com"
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="next"
        editable={!submitting}
        testID="sign-in-email"
      />
      <FormField
        label="SENHA"
        value={senha}
        onChangeText={setSenha}
        placeholder="Sua senha"
        secureTextEntry
        autoComplete="password"
        returnKeyType="done"
        onSubmitEditing={() => {
          void handleSubmit();
        }}
        editable={!submitting}
        testID="sign-in-password"
      />
      {error ? <InlineMessage tone="error" message={error} /> : null}
      <PrimaryButton
        label="ENTRAR"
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
