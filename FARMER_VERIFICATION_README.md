# Farmer sign-up and optional verification

## What changed
- Sign-up now asks **"Do you grow crops or work on a farm?"**: *Yes, I farm* → Farmer, *No* → Public. NDMA/PDMA officers use the small "Register as officer" link.
- Farmers fill in: village/mouza, how they farm (own / family / rented / batai), and for each field the crop (all 77 crops), area (acres or kanal) and water source (canal / tubewell / both / rain).
- **Farmers get full access straight after sign-up.** Only NDMA/PDMA officers still wait for approval.
- **Verification is optional.** Farmers can tick "Verify me now" at sign-up, or use Farmer → Settings → *Get verified*. They upload CNIC front and back plus ONE proof:
  1. Kissan Card / Benazir Hari Card
  2. Land record (Fard / Form VII / jamabandi)
  3. Lease or batai agreement
  4. Letter from numberdar / UC / agriculture field assistant (for farmers with no papers)
- Admin Portal → Access requests → **Farmer verification** tab: a 4-point checklist, then *Verify*, *Ask for more info* (with a note) or *Not accepted*. Documents are deleted from storage once the decision is final.
- Complaints show **Verified farmer** / **Not verified** next to farmer reports.
- Only a masked CNIC is stored (35201-*******-1).

## Supabase: run once
Open Supabase → SQL Editor, paste `supabase/AGRIWATCH_FARMER_VERIFICATION.sql`, and run it.
The last line prints how many farmers are in each verification state.

Until the SQL has been run, sign-up still works the old way: farmers are saved as "pending", with no new columns.

## Files
New: `src/services/farmerVerificationService.js`, `src/components/FarmDetailsFields.jsx`,
`src/components/FarmerVerificationForm.jsx`, `src/pages/adminportal/FarmerVerificationQueue.jsx`,
`src/styles/verification.css`, `supabase/AGRIWATCH_FARMER_VERIFICATION.sql`

Changed: `src/pages/Signup.jsx`, `src/pages/CompleteProfile.jsx`, `src/pages/farmer/FarmerSettings.jsx`,
`src/pages/adminportal/AdminPortalRequests.jsx`, `src/pages/adminportal/AdminPortalComplaints.jsx`,
`src/pages/admin/Complaints.jsx`, `src/hooks/useAdminPortalData.js`, `src/services/farmerFieldService.js`,
`src/supabase/complaintsApi.js`, `src/supabase/reportContract.js`
