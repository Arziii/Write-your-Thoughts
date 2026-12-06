import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { authService } from '../../services/authService'
import { Mail, ArrowRight, CheckCircle2 } from 'lucide-react'
import { useToastStore } from '../../stores/toastStore'

export default function VerifyEmailPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { addToast } = useToastStore()
  const initialEmail = ((location.state as { email?: string } | null)?.email || '').trim()
  const [email, setEmail] = useState(initialEmail)
  const [isResending, setIsResending] = useState(false)
  const [isVerified, setIsVerified] = useState(false)
  const [countdown, setCountdown] = useState(3)

  useEffect(() => {
    const { data: { subscription } } = authService.onAuthStateChange((_event, user) => {
      if (user) {
        setIsVerified(true)
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (isVerified) {
      const timer = setInterval(() => {
        setCountdown((c) => {
          if (c <= 1) {
            clearInterval(timer)
            navigate('/')
            return 0
          }
          return c - 1
        })
      }, 1000)
      return () => clearInterval(timer)
    }
    return undefined
  }, [isVerified, navigate])

  const handleResend = async () => {
    if (!email.trim()) {
      addToast('Enter your email address below to resend the verification link.', 'info')
      return
    }
    setIsResending(true)
    try {
      const { error } = await authService.resendVerificationEmail(email)
      if (error) {
        addToast(error.message || 'Could not resend verification email.', 'error')
      } else {
        addToast('Verification email resent. Please check your inbox.', 'success')
      }
    } finally {
      setIsResending(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-950 p-4">
      <div className="w-full max-w-md rounded-2xl bg-surface-900 border border-surface-800 p-8 shadow-2xl">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-accent-500/10">
            {isVerified ? (
               <CheckCircle2 className="h-8 w-8 text-accent-500" />
            ) : (
               <Mail className="h-8 w-8 text-accent-500" />
            )}
          </div>
          
          <h1 className="text-2xl font-bold text-surface-50">
            {isVerified ? 'Email Verified!' : 'Check your email'}
          </h1>
          
          <p className="mt-2 text-surface-400 leading-relaxed">
            {isVerified 
              ? 'Your email has been verified successfully. Your account has been created.'
              : 'We\'ve sent a verification link to your email address. Please click the link to verify your account.'}
          </p>
        </div>

        {isVerified ? (
          <div className="text-center">
            <p className="text-surface-400 mb-4">Redirecting in {countdown}...</p>
            <button
              onClick={() => navigate('/')}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-accent-600 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-500"
            >
              Continue to Workspace
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-surface-800/50 p-4 text-center">
              <div className="h-5 w-5 border-2 border-accent-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-surface-400">Waiting for verification...</p>
            </div>
            
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address for resend"
              aria-label="Email address"
              className="w-full rounded-xl border border-surface-700 bg-surface-950 px-3.5 py-2.5 text-sm text-surface-100 placeholder:text-surface-500"
            />

            <button
              type="button"
              onClick={handleResend}
              disabled={isResending}
              className="w-full rounded-xl border border-surface-700 bg-transparent px-4 py-3 text-sm font-medium text-surface-300 transition-colors hover:bg-surface-800 hover:text-white disabled:opacity-50"
            >
              {isResending ? 'Sending…' : 'Resend verification email'}
            </button>

            <button
              onClick={() => navigate('/login')}
              className="text-sm text-accent-400 hover:text-accent-300 mt-2"
            >
              Back to login
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
