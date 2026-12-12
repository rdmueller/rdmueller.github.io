// docToolchain builds the architecture documentation: ./dtcw generateHTML
// The site itself is built by `npm run build:site` (ADR-003).
outputPath = 'build/docs'
inputPath = 'docs'

inputFiles = [
    [file: 'arc42/arc42.adoc', formats: ['html']],
    [file: 'arc42/linkwild.adoc', formats: ['html']],
]

imageDirs = []

taskInputsDirs = ["${inputPath}"]
taskInputsFiles = []
