'use client';

import { SearchOutlined } from './icons';
import { ConfigProvider, Input } from 'antd';
import { useRouter } from 'next/navigation';

export function SearchBox() {
  const router = useRouter();

  function handleSearch(value: string) {
    const keyword = value.trim();
    if (keyword) router.push(`/tim-kiem?q=${encodeURIComponent(keyword)}`);
  }

  return (
    <ConfigProvider theme={{ token: { colorBorder: '#e11d74' } }}>
      <Input.Search
        aria-label="Tìm kiếm sản phẩm"
        enterButton={<SearchOutlined aria-label="Tìm kiếm" />}
        maxLength={100}
        onSearch={handleSearch}
        placeholder="Bạn muốn tìm gì hôm nay?"
        size="large"
      />
    </ConfigProvider>
  );
}
