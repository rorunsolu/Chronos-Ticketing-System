import Auth from "@/components/auth";
import { PublicHeader } from "@/components/public-header";

const LoginPage = () => {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <Auth authType="signin" />
    </div>
  );
};

export default LoginPage;
