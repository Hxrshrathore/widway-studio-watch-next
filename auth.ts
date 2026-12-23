import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { isNeonConfigured } from './server/config.ts';
import { verifyPassword } from './server/password.ts';
import { neonGetCredentialsUserByEmail } from './server/storage/neon.ts';
import { getLocalCredentialsUserByEmail } from './server/credentialsLocal.ts';

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: '/?view=login',
  },
  providers: [
    Credentials({
      name: 'Email & Password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email =
          typeof credentials?.email === 'string'
            ? credentials.email.trim().toLowerCase()
            : '';
        const password =
          typeof credentials?.password === 'string' ? credentials.password : '';

        if (!email || !password) return null;

        const user = isNeonConfigured()
          ? await neonGetCredentialsUserByEmail(email)
          : getLocalCredentialsUserByEmail(email);

        if (!user) return null;
        if (!verifyPassword(password, user.passwordHash)) return null;

        return {
          id: user.id,
          email: user.primaryEmail,
          name: user.displayName || user.primaryEmail.split('@')[0],
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) {
        token.uid = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && typeof token.uid === 'string') {
        session.user.id = token.uid;
      }
      return session;
    },
  },
});
