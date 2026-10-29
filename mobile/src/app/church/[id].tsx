// Any church's page, opened from Discover, a post or a notification.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { ChurchView } from '@/components/church/ChurchView';
import { getChurch } from '@/lib/church';

export default function ChurchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  useEffect(() => {
    getChurch(String(id)).then((d) => setName(d?.data.name || ''), () => undefined);
  }, [id]);
  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <ChurchView churchId={String(id)} />
    </>
  );
}
