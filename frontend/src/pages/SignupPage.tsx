import Auth from "@/components/auth";
import { PublicHeader } from "@/components/public-header";

const SignupPage = () => {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <Auth authType="signup" />
    </div>
  );
};

export default SignupPage;
