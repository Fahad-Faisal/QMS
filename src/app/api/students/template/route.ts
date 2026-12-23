import * as XLSX from 'xlsx'

export async function GET() {
  const sampleRows = [
    {
      'Roll No': '205',
      Name: 'TARIQUL ISLAM',
      'Father Name': 'MD ABDUL KARIM',
      'Mobile Number': '01712345678',
      Email: 'tariqul@gmail.com',
      Shift: 'SHIFT_2',
      Gender: 'MALE',
      'Avatar URL': '',
    },
    {
      'Roll No': '206',
      Name: 'SABINA YASMIN',
      'Father Name': 'MD HARUN RASHID',
      'Mobile Number': '01812345679',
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
