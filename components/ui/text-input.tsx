import { forwardRef, useLayoutEffect, useState } from "react";
import { Platform, TextInput as NativeInput, type TextInputProps } from "react-native";

// iOS can insert a dictated phrase twice when its interim text is written back
// through value. Keep the native seed stable across edits, even for multiline
// notes. Only a different value from the app (clear, restore, formatting) needs
// a write. Keep the same native view so focus, selection and refs survive.
const IOSInput = forwardRef<NativeInput, TextInputProps & { value: string }>(
  function IOSInput({ value, onChangeText, ...props }, ref) {
    const [field, setField] = useState({ seed: value, text: value });
    const replace = value !== field.text;

    useLayoutEffect(() => {
      if (replace) setField({ seed: value, text: value });
    }, [replace, value]);

    return (
      <NativeInput
        {...props}
        ref={ref}
        defaultValue={replace ? undefined : field.seed}
        value={replace ? value : undefined}
        onChangeText={text => {
          setField(previous => ({ ...previous, text }));
          onChangeText?.(text);
        }}
      />
    );
  },
);

export const TextInput = forwardRef<NativeInput, TextInputProps>(
  function TextInput(props, ref) {
    // Keep OS-managed credential fields on their original autofill path,
    // including while a password is temporarily visible.
    if (Platform.OS !== "ios" || typeof props.value !== "string" || !props.onChangeText ||
        props.secureTextEntry || props.textContentType === "password" ||
        props.textContentType === "newPassword" || props.textContentType === "oneTimeCode") {
      return <NativeInput {...props} ref={ref} />;
    }
    return <IOSInput {...props} value={props.value} ref={ref} />;
  },
);
