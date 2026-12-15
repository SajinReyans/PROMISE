import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { normalizeSupabaseError } from '../lib/errors';
import { MAX_AVATAR_BYTES } from '../services/profile.service';
import { colors, space } from '../theme';
import { Button, Card, Sheet, T } from './ui';

export interface SelectedAvatarAsset {
  uri: string;
  mimeType?: string | null;
  fileSize?: number | null;
  base64?: string | null;
}

interface ProfileImagePickerProps {
  visible: boolean;
  currentAvatarUrl: string | null | undefined;
  userName: string;
  onClose: () => void;
  onUpload: (asset: SelectedAvatarAsset) => Promise<void>;
  onRemove: () => Promise<void>;
}

export function ProfileImagePicker({
  visible,
  currentAvatarUrl,
  userName,
  onClose,
  onUpload,
  onRemove,
}: ProfileImagePickerProps) {
  const [preview, setPreview] = useState<SelectedAvatarAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetAndClose = () => {
    if (busy) return;
    setPreview(null);
    setError(null);
    onClose();
  };

  const pickImage = async () => {
    setError(null);
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setError('GALLERY PERMISSION IS REQUIRED TO SELECT A PHOTO.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        base64: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_AVATAR_BYTES) {
        setError('IMAGE MUST BE 5 MB OR SMALLER.');
        return;
      }

      setPreview({
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileSize: asset.fileSize,
        base64: asset.base64,
      });
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    }
  };

  const handleSave = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      await onUpload(preview);
      setPreview(null);
      onClose();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    setError(null);
    try {
      await onRemove();
      setPreview(null);
      onClose();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const activeUri = preview?.uri ?? currentAvatarUrl ?? null;

  return (
    <Sheet visible={visible} onClose={resetAndClose} title="PROFILE PICTURE">
      <Card style={{ alignItems: 'center', gap: space.md, padding: space.xl }}>
        <View
          style={{
            width: 112,
            height: 112,
            backgroundColor: colors.plum,
            borderWidth: 1,
            borderColor: colors.rose,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {activeUri ? (
            <Image source={{ uri: activeUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : userName.trim() ? (
            <T v="hero" color={colors.rose}>{userName.trim()[0].toUpperCase()}</T>
          ) : (
            <Ionicons name="person-outline" size={42} color={colors.rose} />
          )}
        </View>
        <T v="micro" color={colors.muted}>
          {preview ? 'PREVIEW READY — TAP SAVE TO APPLY' : currentAvatarUrl ? 'CURRENT PROFILE PICTURE' : 'NO PROFILE PICTURE SET'}
        </T>
        <T v="micro" color={colors.muted}>JPEG, PNG, WEBP, OR GIF • MAX 5 MB</T>
      </Card>

      {error ? <T v="caption" color={colors.rose}>{error}</T> : null}

      <View style={{ gap: space.sm }}>
        <Button label={currentAvatarUrl || preview ? 'CHOOSE DIFFERENT PHOTO' : 'SELECT FROM GALLERY'} variant="secondary" onPress={() => { void pickImage(); }} disabled={busy} />
        {preview ? (
          <Button label={busy ? 'UPLOADING...' : 'SAVE PICTURE'} onPress={() => { void handleSave(); }} disabled={busy} />
        ) : null}
        {currentAvatarUrl && !preview ? (
          <Button label={busy ? 'REMOVING...' : 'REMOVE PICTURE'} variant="ghost" onPress={() => { void handleRemove(); }} disabled={busy} />
        ) : null}
      </View>
    </Sheet>
  );
}
