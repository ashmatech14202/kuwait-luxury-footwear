import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Lock, Mail, Eye, EyeOff, Loader2 } from 'lucide-react';

const AdminLoginPage = () => {
  const { signIn, signUp, user, isAdmin, isDriver, isStaff, loading: authLoading } = useAdminAuth();
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && user && (isAdmin || isDriver || isStaff)) {
      navigate(isDriver && !isAdmin && !isStaff ? '/admin/orders' : '/admin', { replace: true });
    }
  }, [user, isAdmin, isDriver, isStaff, authLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please fill in all fields');
      return;
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      if (isSignUp) {
        const { error } = await signUp(email, password);
        if (error) {
          toast.error(error);
        } else {
          toast.success('Account created! You are now logged in as admin.');
        }
      } else {
        const { error } = await signIn(email, password);
        if (error) {
          toast.error(error);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="SRK Collection" className="h-16 mx-auto mb-4" />
          <h1 className="font-heading text-2xl font-bold uppercase tracking-wider text-foreground">Admin Panel</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            {isSignUp ? 'Create your admin account' : 'Sign in to manage your store'}
          </p>
        </div>

        <div className="bg-card border border-border rounded-lg p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="admin@srkcollection.kw"
                  className="pl-10"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 pr-10"
                  required
                  minLength={6}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="w-full bg-primary text-primary-foreground py-3 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Please wait...' : isSignUp ? 'Create Admin Account' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button onClick={() => setIsSignUp(!isSignUp)}
              className="font-body text-sm text-muted-foreground hover:text-primary transition-colors">
              {isSignUp ? 'Already have an account? Sign in' : 'First time? Create admin account'}
            </button>
          </div>
        </div>

        <p className="text-center font-body text-xs text-muted-foreground mt-6">
          Protected area — authorized access only
        </p>
      </div>
    </div>
  );
};

export default AdminLoginPage;
