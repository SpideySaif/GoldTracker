import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../utils/theme';

const POLICY_URL = 'https://spideysaif.github.io/GoldTracker/privacy-policy.html';

const fallbackBlocks = [
  {
    type: 'h1',
    text: 'GoldVault Privacy Policy',
  },
  {
    type: 'p',
    text: 'Last updated: December 25, 2026',
    updated: true,
  },
  {
    type: 'p',
    text: 'GoldVault is a gold portfolio tracker for managing gold jewellery, coins, and bars. This policy explains how GoldVault handles information.',
  },
  {
    type: 'h2',
    title: 'Information stored by the app',
    body: 'Portfolio information that you enter, including holding details, purchase information, stores, jewellery types, and images or attachments, is stored locally on your device. GoldVault does not require an account and does not send this portfolio information to our servers.',
  },
  {
    type: 'h2',
    title: 'Gold-rate data',
    body: 'When you refresh rates, the app requests publicly available market-rate and currency data from third-party services. These requests may include standard technical information such as your IP address, which is handled by those services according to their own privacy policies. GoldVault stores the last successful rates and rate history locally on your device.',
  },
  {
    type: 'h2',
    title: 'Backup and restore',
    body: 'Backup files are created by the app on your device. If you choose to share, export, or restore a backup, that action is controlled by your device and the destination you select. GoldVault does not upload backups to a GoldVault server.',
  },
  {
    type: 'h2',
    title: 'Data sharing',
    body: 'We do not sell, rent, or share your portfolio information. GoldVault does not use your data for advertising or profiling.',
  },
  {
    type: 'h2',
    title: 'Children’s privacy',
    body: 'GoldVault is not directed to children under 13, and we do not knowingly collect personal information from children.',
  },
  {
    type: 'h2',
    title: 'Data security and deletion',
    body: 'Your locally stored data can be removed by deleting the app or clearing its app data through your device settings. Device backups or files that you separately export may remain under your control.',
  },
  {
    type: 'h2',
    title: 'Changes to this policy',
    body: 'We may update this policy when the app’s practices change. The latest version will be published at this page.',
  },
  {
    type: 'h2',
    title: 'Contact',
    body: 'For privacy questions, contact goldvaultapp.support@gmail.com.',
  },
];

function decodeHtml(value) {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;|&apos;/g, '’')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .trim();
}

function parsePolicyHtml(html) {
  const blocks = [];
  const blockPattern = /<(h1|h2|p)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;

  while ((match = blockPattern.exec(html)) !== null) {
    const text = decodeHtml(match[2]);
    if (text) blocks.push({ type: match[1].toLowerCase(), text, updated: /updated/i.test(match[2]) });
  }

  return blocks.length > 0 ? blocks : null;
}

export default function PrivacyPolicyScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [blocks, setBlocks] = useState(fallbackBlocks);

  useEffect(() => {
    let active = true;

    fetch(POLICY_URL)
      .then(response => {
        if (!response.ok) throw new Error(`Privacy policy returned HTTP ${response.status}`);
        return response.text();
      })
      .then(html => {
        const remoteBlocks = parsePolicyHtml(html);
        if (active && remoteBlocks) setBlocks(remoteBlocks);
      })
      .catch(() => {
        // Keep the bundled policy available when the device is offline.
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Privacy Policy</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {blocks.map((block, index) => {
          if (block.type === 'h1') {
            return <Text key={`${block.type}-${index}`} style={styles.title}>{block.text}</Text>;
          }

          if (block.type === 'h2') {
            return (
              <View key={`${block.type}-${index}`} style={styles.section}>
                <Text style={styles.sectionTitle}>{block.text || block.title}</Text>
                {block.body ? <Text style={styles.paragraph}>{block.body}</Text> : null}
              </View>
            );
          }

          return (
            <Text key={`${block.type}-${index}`} style={block.updated ? styles.updated : styles.paragraph}>
              {block.text || block.body}
            </Text>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    minHeight: 66,
    paddingHorizontal: 18,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: { width: 38, height: 38, justifyContent: 'center' },
  backIcon: { color: COLORS.goldLight, fontSize: 38, lineHeight: 38, fontWeight: '300' },
  headerTitle: { flex: 1, color: COLORS.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  headerSpacer: { width: 38 },
  content: { padding: 22 },
  title: { color: COLORS.gold, fontSize: 25, fontWeight: '800', lineHeight: 32, marginBottom: 6 },
  updated: { color: COLORS.textSub, fontSize: 13, marginBottom: 22 },
  section: { marginTop: 8, marginBottom: 12 },
  sectionTitle: { color: COLORS.goldLight, fontSize: 18, fontWeight: '700', lineHeight: 24, marginBottom: 7 },
  paragraph: { color: COLORS.text, fontSize: 15, lineHeight: 24 },
});
