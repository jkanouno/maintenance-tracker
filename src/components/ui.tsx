// Shared building blocks. Every control is at least 48 pt tall, has a visible
// text label (or an accessibilityLabel when it is icon-only), and reports its
// role and state to VoiceOver / TalkBack.

import { type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { colors, fonts, minTouch, typeScale, type TextVariant } from '@/theme';

import { Icon, type IconName } from './icon';

// ---- Text ------------------------------------------------------------------

type TxtProps = TextProps & {
  variant?: TextVariant;
  bold?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
};

/** All app text goes through here so the text-size setting applies everywhere. */
export function Txt({ variant = 'body', bold, color = colors.ink, style, ...rest }: TxtProps) {
  const { textScale } = useApp();
  const size = Math.round(typeScale[variant] * textScale);
  const isHeading = variant === 'h1' || variant === 'h2' || variant === 'h3';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={2}
      style={[
        {
          fontFamily: bold || isHeading ? fonts.bold : fonts.regular,
          fontSize: size,
          lineHeight: Math.round(size * (isHeading ? 1.2 : 1.4)),
          color,
        },
        style,
      ]}
      {...rest}
    />
  );
}

// ---- Screen ----------------------------------------------------------------

type ScreenProps = {
  children: ReactNode;
  footer?: ReactNode;
  header?: ReactNode;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
};

/** A scrolling screen with an optional pinned footer (for the main action). */
export function Screen({ children, footer, header, edges = ['top'], contentStyle }: ScreenProps) {
  return (
    <SafeAreaView edges={edges} style={styles.screen}>
      {header}
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, contentStyle]}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <SafeAreaView edges={['bottom']} style={styles.footer}>{footer}</SafeAreaView> : null}
    </SafeAreaView>
  );
}

export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <View style={styles.backRow}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Back to ${label}`}
        hitSlop={8}
        style={({ pressed }) => [styles.backLink, pressed && styles.pressed]}>
        <Icon name="chevronLeft" size={22} color={colors.primary} strokeWidth={2.6} />
        <Txt bold color={colors.primary}>{label}</Txt>
      </Pressable>
    </View>
  );
}

export function Section({ title, children, style }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.section, style]}>
      {title ? <Txt variant="h2">{title}</Txt> : null}
      {children}
    </View>
  );
}

// ---- Buttons ---------------------------------------------------------------

type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'dashed' | 'danger';
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, icon, variant = 'primary', style, ...rest }: ButtonProps) {
  const fg = variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.warnText : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'dashed' && styles.buttonDashed,
        variant === 'danger' && styles.buttonDanger,
        pressed && styles.pressed,
        style,
      ]}
      {...rest}>
      {icon ? <Icon name={icon} size={22} color={variant === 'dashed' ? colors.ink : fg} strokeWidth={2.4} /> : null}
      <Txt bold color={variant === 'dashed' ? colors.ink : fg} style={styles.center}>{label}</Txt>
    </Pressable>
  );
}

/** A text link styled control (for secondary actions like "Type it in instead"). */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => [styles.textLink, pressed && styles.pressed]}>
      <Txt bold color={colors.primary} style={styles.underline}>{label}</Txt>
    </Pressable>
  );
}

/** Selectable pill. Use role "radio" inside a single-choice group. */
export function Chip({
  label, selected, onPress, role = 'radio',
}: { label: string; selected: boolean; onPress: () => void; role?: 'radio' | 'button' }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { checked: selected } : { selected }}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}>
      {selected ? <Icon name="check" size={18} color={colors.onPrimary} strokeWidth={3} /> : null}
      <Txt variant="small" bold color={selected ? colors.onPrimary : colors.ink}>{label}</Txt>
    </Pressable>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}>
      <View style={[styles.checkBox, checked && styles.checkBoxOn]}>
        {checked ? <Icon name="check" size={20} color={colors.onPrimary} strokeWidth={3} /> : null}
      </View>
      <Txt style={styles.flex}>{label}</Txt>
    </Pressable>
  );
}

// ---- Form fields -----------------------------------------------------------

type FieldProps = TextInputProps & {
  label: string;
  note?: string; // e.g. "(needed)" or "(optional)"
  hint?: string;
  warning?: string;
  error?: string;
};

export function Field({ label, note, hint, warning, error, style, ...input }: FieldProps) {
  const { textScale } = useApp();
  const size = Math.round(typeScale.body * textScale);
  return (
    <View style={styles.field}>
      <Txt bold>
        {label}
        {note ? <Txt color={colors.muted}> {note}</Txt> : null}
      </Txt>
      {hint ? <Txt variant="caption" color={colors.muted}>{hint}</Txt> : null}
      {warning ? <Notice tone="warn" icon="warning" text={warning} compact /> : null}
      <TextInput
        accessibilityLabel={`${label}${note ? ` ${note}` : ''}`}
        accessibilityHint={warning ?? hint}
        placeholderTextColor={colors.borderStrong}
        maxFontSizeMultiplier={2}
        style={[
          styles.input,
          { fontSize: size, minHeight: Math.max(56, size * 2.6) },
          input.multiline && styles.inputMultiline,
          warning ? styles.inputWarn : null,
          error ? styles.inputError : null,
          style,
        ]}
        {...input}
      />
      {error ? (
        <Txt variant="small" bold color={colors.warnText} accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : null}
    </View>
  );
}

// ---- Cards & notices -------------------------------------------------------

export function Card({ children, style, tone = 'plain' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'plain' | 'warn' | 'ok' }) {
  return (
    <View style={[styles.card, tone === 'warn' && styles.cardWarn, tone === 'ok' && styles.cardOk, style]}>
      {children}
    </View>
  );
}

export function Notice({ tone, icon, text, compact }: { tone: 'warn' | 'ok' | 'info'; icon: IconName; text: string; compact?: boolean }) {
  const fg = tone === 'warn' ? colors.warnText : tone === 'ok' ? colors.ok : colors.primary;
  const bg = tone === 'warn' ? colors.warnBg : tone === 'ok' ? colors.okBg : colors.primarySoft;
  return (
    <View style={[styles.notice, { backgroundColor: bg }, compact && styles.noticeCompact]}>
      <Icon name={icon} size={20} color={fg} strokeWidth={2.4} />
      <Txt variant="small" bold color={fg} style={styles.flex}>{text}</Txt>
    </View>
  );
}

/** A tappable list row with a title, subtitle and chevron. */
export function RowLink({ title, subtitle, onPress, accessibilityHint }: { title: string; subtitle?: string; onPress: () => void; accessibilityHint?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.flex}>
        <Txt bold>{title}</Txt>
        {subtitle ? <Txt variant="small" color={colors.muted}>{subtitle}</Txt> : null}
      </View>
      <Icon name="chevronRight" size={22} strokeWidth={2.4} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  underline: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.75 },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 32, gap: 24 },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  backRow: { paddingHorizontal: 12, paddingTop: 4, flexDirection: 'row' },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: minTouch, paddingHorizontal: 8 },
  section: { gap: 12 },
  button: {
    minHeight: 56,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary },
  buttonDashed: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong },
  buttonDanger: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.warnBorder },
  textLink: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  chip: {
    minHeight: minTouch,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: minTouch },
  checkBox: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  field: { gap: 6 },
  input: {
    borderWidth: 2,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.ink,
    fontFamily: fonts.regular,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top' },
  inputWarn: { borderColor: colors.warnBorder, borderWidth: 3 },
  inputError: { borderColor: colors.warnBorder, borderWidth: 3 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  cardWarn: { backgroundColor: colors.warnBg, borderColor: colors.warnBorder },
  cardOk: { backgroundColor: colors.okBg, borderColor: colors.ok },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: 10 },
  noticeCompact: { paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
