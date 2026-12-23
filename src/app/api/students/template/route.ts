import * as XLSX from 'xlsx'

export async function GET() {
  const sampleRows = [
    {
      'Roll No': 'DL-051',
      Name: 'Tariqul Islam',
      Phone: '+8801712345678',
      Email: 'tariqul@gmail.com',
      Shift: 'SHIFT_1',
      Gender: 'MALE',
      'Avatar URL': '',
    },
    {
      'Roll No': 'DL-052',
      Name: 'Sabina Yasmin',
      Phone: '+8801812345679',
      Email: 'sabina@gmail.com',
      Shift: 'SHIFT_2',
      Gender: 'FEMALE',
      'Avatar URL': '',
    },
  ]

  const worksheet = XLSX.utils.json_to_sheet(sampleRows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students')
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="drivequeue-students-template.xlsx"',
    },
  })
}
