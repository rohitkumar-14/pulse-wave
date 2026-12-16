import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme } from '../types/music';

interface Props {
  uri?: string;
  size?: number;
  borderRadius?: number;
  theme: AppTheme;
  iconName?: keyof typeof Ionicons.glyphMap;
}

export const ArtworkImage: React.FC<Props> = ({
  uri,
  size = 52,
  borderRadius = 10,
  theme,
  iconName = 'musical-notes',
}) => {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={[
          styles.image,
          {
            width: size,
            height: size,
            borderRadius,
            backgroundColor: theme.surfaceHigh,
          },
        ]}
        resizeMode="cover"
      />
    );
  }

  return (
    <View
      style={[
        styles.placeholder,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: theme.surfaceHigh,
          borderColor: theme.border,
        },
      ]}
    >
      <Ionicons name={iconName} size={Math.max(18, Math.floor(size * 0.44))} color={theme.primary} />
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    overflow: 'hidden',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
