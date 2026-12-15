# Invoked by check-test-keys.mjs with a private output pipe. No secrets on the command line.
$ErrorActionPreference = 'Stop'
if (-not [Console]::IsOutputRedirected) { throw 'Start check-test-keys.mjs instead.' }
Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object Windows.Forms.Form
$form.Text = 'Lean Is Law - Test checkout'
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.AutoScaleMode = 'Font'
$form.Font = New-Object Drawing.Font('Segoe UI', 10)
$form.ClientSize = New-Object Drawing.Size(480, 300)

function Add-FieldLabel([string]$Caption, [int]$Y) {
    $label = New-Object Windows.Forms.Label
    $label.Text = $Caption
    $label.SetBounds(22, $Y, 438, $(if ($Y -eq 15) { 50 } else { 24 }))
    $form.Controls.Add($label)
}
function Add-MaskedField([int]$Y) {
    $box = New-Object Windows.Forms.TextBox
    $box.UseSystemPasswordChar = $true
    $box.SetBounds(22, $Y, 436, 30)
    $form.Controls.Add($box)
    return $box
}
Add-FieldLabel 'Paste your matching Razorpay test keys. Only verified keys will be saved to the Cloudflare test site.' 15
Add-FieldLabel 'Test Key ID (starts with rzp_test_)' 68
$idBox = Add-MaskedField 93
Add-FieldLabel 'Test Key Secret' 134
$secretBox = Add-MaskedField 159
Add-FieldLabel 'No order or payment will be created.' 197
$cancel = New-Object Windows.Forms.Button
$cancel.Text = 'Cancel'
$cancel.DialogResult = 'Cancel'
$cancel.SetBounds(200, 242, 98, 36)
$form.Controls.Add($cancel)
$form.CancelButton = $cancel
$save = New-Object Windows.Forms.Button
$save.Text = 'Check and save'
$save.DialogResult = 'OK'
$save.SetBounds(308, 242, 150, 36)
$form.Controls.Add($save)
$form.AcceptButton = $save
$update = { $save.Enabled = ($idBox.Text.Trim() -cmatch '^rzp_test_[A-Za-z0-9]+$' -and $secretBox.Text.Trim().Length -gt 0) }
$idBox.Add_TextChanged($update)
$secretBox.Add_TextChanged($update)
& $update
$form.Add_Shown({ $form.Activate(); [void]$idBox.Focus() })
try {
    if ($form.ShowDialog() -eq 'OK') {
        [Console]::Out.Write((ConvertTo-Json -Compress -InputObject @($idBox.Text.Trim(), $secretBox.Text.Trim())))
    }
} finally {
    $idBox.Clear()
    $secretBox.Clear()
    $form.Dispose()
}
