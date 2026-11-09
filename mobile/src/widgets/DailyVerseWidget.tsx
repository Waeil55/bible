import { Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundColor } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

type Props = { verse: string; reference: string };

const DailyVerseWidget = (props: Props, environment: WidgetEnvironment) => {
  'widget';
  const limit = environment.widgetFamily === 'systemSmall' ? 100 : 240;
  const verse = props.verse.length > limit ? `${props.verse.slice(0, limit).trim()}…` : props.verse;
  const ink = environment.colorScheme === 'dark' ? '#f5ead8' : '#2b2118';
  return (
    <VStack spacing={6} alignment="leading">
      <Text modifiers={[font({ weight: 'bold', size: 12 }), foregroundColor('#8a3c18')]}>{props.reference}</Text>
      <Text modifiers={[font({ size: 15 }), foregroundColor(ink)]}>{verse}</Text>
      <Text modifiers={[font({ size: 9 }), foregroundColor(ink)]}>Ask Holy Bible</Text>
    </VStack>
  );
};

export default createWidget('DailyVerseWidget', DailyVerseWidget);
