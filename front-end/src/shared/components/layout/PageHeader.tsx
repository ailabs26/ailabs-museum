import type { ReactNode, Ref } from 'react';
import { Group, Text, Title } from '@mantine/core';
import classes from './PageHeader.module.css';

export interface PageHeaderProps {
  title: string;
  description?: string;
  /** nút hành động bên phải (Tạo mới, Lưu...) */
  actions?: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
}

/** Tiêu đề trang chuẩn cho các màn hình Admin. */
export function PageHeader({ title, description, actions, titleRef }: PageHeaderProps) {
  return (
    <header className={classes.header} data-motion="panel">
      <div className={classes.copy}>
        <Title ref={titleRef} tabIndex={titleRef ? -1 : undefined} order={2} className={classes.title}>{title}</Title>
        {description && (
          <Text c="dimmed" size="sm">
            {description}
          </Text>
        )}
      </div>
      {actions && <Group className={classes.actions} gap="xs">{actions}</Group>}
    </header>
  );
}
