import { outlineButton } from '@/components/button-styles';
import { logoutAction } from '@/features/auth/actions';
export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <button type="submit" className={outlineButton}>
        Sair
      </button>
    </form>
  );
}
