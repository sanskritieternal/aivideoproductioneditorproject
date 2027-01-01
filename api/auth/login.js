module.exports = async (req, res) => {
  if (process.env.ALLOW_DEMO_AUTH !== 'true') {
    return res.status(501).json({ error: 'Demo login is disabled. Use Supabase authentication.' });
  }
  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: 'email required' });
  }
  res.status(200).json({ token: 'demo-token', user: { id: 'user-001', email, role: 'owner' } });
};
