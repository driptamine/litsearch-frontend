type Account = {
  username?: string;
  user__username?: string;
  is_superuser?: boolean;
  user?: { username?: string; is_superuser?: boolean };
};

export default function canManageUsernames(account?: Account | null) {
  const username = account?.username || account?.user?.username || account?.user__username;
  return Boolean(account?.is_superuser || account?.user?.is_superuser || username === 'drip');
}
