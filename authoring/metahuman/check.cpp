// Compare the native reader/solver against the shipped WASM instance.
#include <cstdint>
#include <iostream>
#include <fstream>
#include <string>
extern "C" {
 unsigned char* dnaBytes(); float* controls(); float* result();
 int bindFace(unsigned); int solveFace(int);
}
int main(int argc,char** argv){
 if(argc!=4)return 1;
 std::ifstream data(argv[1],std::ios::binary),input(argv[2],std::ios::binary);
 std::ofstream out(argv[3],std::ios::binary);
 data.read(reinterpret_cast<char*>(dnaBytes()),65536);
 if(bindFace(static_cast<unsigned>(data.gcount()))!=20)return 2;
 int sample=0;
 while(input.read(reinterpret_cast<char*>(controls()),20*sizeof(float))){
  if(solveFace(sample++%2)!=64)return 3;
  out.write(reinterpret_cast<char*>(result()),64*sizeof(float));
 }
 return !out.good()||!sample;
}
