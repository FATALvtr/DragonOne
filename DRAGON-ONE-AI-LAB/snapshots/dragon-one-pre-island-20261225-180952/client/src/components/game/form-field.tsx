import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { DragonColors } from '@/constants/dragon-theme';

type FormFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string | null;
  secureTextEntry?: boolean;
  placeholder?: string;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  keyboardType?: TextInputProps['keyboardType'];
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
  editable?: boolean;
  testID?: string;
};

export function FormField({
  label,
  value,
  onChangeText,
  error,
  secureTextEntry = false,
  placeholder,
  autoCapitalize = 'none',
  autoComplete,
  keyboardType,
  returnKeyType,
  onSubmitEditing,
  editable = true,
  testID,
}: FormFieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secureTextEntry);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrapper,
          focused ? styles.inputWrapperFocused : null,
          error ? styles.inputWrapperError : null,
        ]}
      >
        <TextInput
          testID={testID}
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secureTextEntry ? hidden : false}
          placeholder={placeholder}
          placeholderTextColor={DragonColors.textDim}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoComplete={autoComplete}
          keyboardType={keyboardType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label}
        />
        {secureTextEntry ? (
          <Text
            style={styles.toggle}
            onPress={() => setHidden((current) => !current)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar senha' : 'Ocultar senha'}
          >
            {hidden ? 'Mostrar' : 'Ocultar'}
          </Text>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  label: {
    color: DragonColors.goldSoft,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  inputWrapper: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: DragonColors.border,
    backgroundColor: DragonColors.background,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  inputWrapperFocused: {
    borderColor: DragonColors.gold,
  },
  inputWrapperError: {
    borderColor: DragonColors.dangerBorder,
  },
  input: {
    flex: 1,
    minHeight: 46,
    color: DragonColors.text,
    fontSize: 15,
    paddingVertical: 8,
  },
  toggle: {
    color: DragonColors.gold,
    fontSize: 12,
    fontWeight: '700',
    paddingLeft: 10,
    paddingVertical: 8,
  },
  error: {
    color: DragonColors.danger,
    fontSize: 12,
    lineHeight: 16,
  },
});
