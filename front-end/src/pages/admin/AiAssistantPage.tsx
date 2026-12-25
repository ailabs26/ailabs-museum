import { useState } from 'react';
import { Tabs } from '@mantine/core';
import { IconChartBar, IconHistory, IconPlugConnected, IconSettings } from '@tabler/icons-react';
import { PERMISSIONS } from '@/core/auth/permissions';
import { useAuth } from '@/core/auth/use-auth';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { OverviewTab } from './ai-assistant/OverviewTab';
import { ProvidersTab } from './ai-assistant/ProvidersTab';
import { QuestionsTab } from './ai-assistant/QuestionsTab';
import { SettingsTab } from './ai-assistant/SettingsTab';

/** Quản trị trợ lý AI: thống kê lưu lượng, nhà cung cấp LLM, cài đặt/chỉ mục, lịch sử câu hỏi + xuất dữ liệu. */
export function AiAssistantPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.APIKEY_MANAGE);
  const [tab, setTab] = useState<string | null>('overview');

  return (
    <>
      <PageHeader
        title="Trợ lý AI"
        description="Khách hỏi đáp về hiện vật và bài viết; trợ lý chỉ trả lời từ nội dung đã công khai và luôn kèm nguồn."
      />
      <Tabs value={tab} onChange={setTab} keepMounted={false}>
        <Tabs.List mb="lg">
          <Tabs.Tab value="overview" leftSection={<IconChartBar size={16} />}>Tổng quan</Tabs.Tab>
          <Tabs.Tab value="providers" leftSection={<IconPlugConnected size={16} />}>Nhà cung cấp</Tabs.Tab>
          <Tabs.Tab value="settings" leftSection={<IconSettings size={16} />}>Cài đặt &amp; chỉ mục</Tabs.Tab>
          <Tabs.Tab value="questions" leftSection={<IconHistory size={16} />}>Lịch sử câu hỏi</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="overview"><OverviewTab /></Tabs.Panel>
        <Tabs.Panel value="providers"><ProvidersTab canManage={canManage} /></Tabs.Panel>
        <Tabs.Panel value="settings"><SettingsTab canManage={canManage} /></Tabs.Panel>
        <Tabs.Panel value="questions"><QuestionsTab /></Tabs.Panel>
      </Tabs>
    </>
  );
}
